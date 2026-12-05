use anyhow::{anyhow, bail, Context, Result};
use clap::{Parser, Subcommand, ValueEnum};
use futures_util::StreamExt;
use reqwest::{Client, Response};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::fs::{self, File};
use std::io::Write;
use std::path::PathBuf;
use std::process::Stdio;
use tokio::io::{AsyncBufReadExt, BufReader, Stdin};

mod commands;
mod framework;
mod services;

#[derive(Parser)]
#[command(name = "plume", version, about = "Command-line client for Plume")]
struct Cli {
    #[arg(long, global = true, help = "Plume backend URL")]
    api_url: Option<String>,
    #[arg(long, global = true, help = "Set the active Plume workspace")]
    workspace: Option<PathBuf>,
    #[arg(long, global = true, help = "Model ID or auto")]
    model: Option<String>,
    #[arg(long, global = true, value_enum, help = "Default chat mode")]
    mode: Option<Mode>,
    #[arg(long, global = true, value_enum, help = "Tool permission policy")]
    permissions: Option<PermissionMode>,
    #[command(subcommand)]
    command: Option<Command>,
}

#[derive(Subcommand)]
enum Command {
    #[command(about = "Make a request to the Plume API")]
    Api {
        #[arg(value_name = "METHOD")]
        method: String,
        #[arg(value_name = "PATH")]
        path: String,
        #[arg(short = 'd', long, help = "Request body")]
        data: Option<String>,
        #[arg(short = 'H', long = "header", value_name = "NAME:VALUE")]
        header: Vec<String>,
        #[arg(long = "param", value_name = "KEY=VALUE")]
        param: Vec<String>,
    },
    #[command(about = "Debug and inspect Plume")]
    Debug {
        #[command(subcommand)]
        command: DebugCommand,
    },
    #[command(about = "Start the Plume backend")]
    Serve,
    #[command(about = "Manage the Plume backend process")]
    Service {
        #[command(subcommand)]
        command: ServiceCommand,
    },
    #[command(about = "Check the backend connection")]
    Doctor,
    #[command(about = "List available models")]
    Models { query: Option<String> },
    #[command(about = "Send a message or start interactive chat")]
    Chat {
        #[arg(value_name = "MESSAGE", num_args = 0..)]
        message: Vec<String>,
    },
}

#[derive(Subcommand)]
enum DebugCommand {
    #[command(about = "List the built-in agent roles")]
    Agents,
}

#[derive(Clone, Copy, Debug, ValueEnum)]
enum Mode {
    Chat,
    Agent,
    Code,
    Debug,
    Plan,
    Build,
    Test,
    Refactor,
    Git,
}

impl Mode {
    fn as_str(self) -> &'static str {
        match self {
            Self::Chat => "chat",
            Self::Agent => "agent",
            Self::Code => "code",
            Self::Debug => "debug",
            Self::Plan => "plan",
            Self::Build => "build",
            Self::Test => "test",
            Self::Refactor => "refactor",
            Self::Git => "git",
        }
    }

    fn parse(input: &str) -> Option<Self> {
        match input.to_lowercase().as_str() {
            "chat" => Some(Self::Chat),
            "agent" => Some(Self::Agent),
            "code" => Some(Self::Code),
            "debug" => Some(Self::Debug),
            "plan" => Some(Self::Plan),
            "build" => Some(Self::Build),
            "test" => Some(Self::Test),
            "refactor" => Some(Self::Refactor),
            "git" => Some(Self::Git),
            _ => None,
        }
    }
}

#[derive(Clone, Copy, Debug, ValueEnum)]
enum PermissionMode {
    Ask,
    Auto,
}

impl PermissionMode {
    fn as_str(self) -> &'static str {
        match self {
            Self::Ask => "ask",
            Self::Auto => "auto",
        }
    }
}

struct Settings {
    model: String,
    mode: Mode,
    permissions: PermissionMode,
}

struct ApiClient {
    base_url: String,
    http: Client,
}

impl ApiClient {
    fn new(base_url: String) -> Result<Self> {
        let base_url = base_url.trim_end_matches('/').to_owned();
        let http = Client::builder().build().context("create HTTP client")?;
        Ok(Self { base_url, http })
    }

    async fn checked(&self, response: Response) -> Result<Response> {
        let status = response.status();
        if status.is_success() {
            return Ok(response);
        }
        let body = response.text().await.unwrap_or_default();
        let message = serde_json::from_str::<Value>(&body)
            .ok()
            .and_then(|value| value.get("error")?.as_str().map(str::to_owned))
            .unwrap_or_else(|| body.trim().to_owned());
        let detail = if message.is_empty() {
            status.to_string()
        } else {
            message
        };
        bail!("Plume API returned {}: {}", status, detail)
    }

    async fn get_json<T: for<'de> Deserialize<'de>>(&self, path: &str) -> Result<T> {
        let response = self
            .http
            .get(format!("{}{}", self.base_url, path))
            .header("Accept", "application/json")
            .send()
            .await
            .with_context(|| format!("connect to {}", self.base_url))?;
        self.checked(response).await?.json().await.context("parse Plume response")
    }

    async fn post_json<T: for<'de> Deserialize<'de>, B: Serialize>(
        &self,
        path: &str,
        body: &B,
    ) -> Result<T> {
        let response = self
            .http
            .post(format!("{}{}", self.base_url, path))
            .header("Accept", "application/json")
            .json(body)
            .send()
            .await
            .with_context(|| format!("connect to {}", self.base_url))?;
        self.checked(response).await?.json().await.context("parse Plume response")
    }

    async fn health(&self) -> Result<Health> {
        self.get_json("/api/health").await
    }

    async fn models(&self) -> Result<Vec<Model>> {
        self.get_json("/api/catalog/all").await
    }

    async fn workspace(&self) -> Result<Workspace> {
        self.get_json("/api/workspace").await
    }

    async fn set_workspace(&self, root: &str) -> Result<WorkspaceUpdate> {
        self.post_json("/api/workspace/root", &WorkspaceRequest { root })
            .await
    }

    async fn answer_permission(&self, id: &str, action: &str) -> Result<()> {
        let _: Value = self
            .post_json("/api/permission", &PermissionAnswer { id, action })
            .await?;
        Ok(())
    }

    async fn answer_decision(&self, id: &str, option_id: &str) -> Result<()> {
        let _: Value = self
            .post_json("/api/decision", &DecisionAnswer { id, option_id })
            .await?;
        Ok(())
    }

    async fn raw_api(
        &self,
        method: &str,
        path: &str,
        data: Option<String>,
        headers: &[String],
        params: &[String],
    ) -> Result<()> {
        let method = method.to_ascii_uppercase();
        if !["DELETE", "GET", "HEAD", "OPTIONS", "PATCH", "POST", "PUT"]
            .contains(&method.as_str())
        {
            bail!("unsupported HTTP method: {}", method);
        }
        if !path.starts_with('/') || path.starts_with("//") {
            bail!("API path must start with a single slash");
        }

        let method = reqwest::Method::from_bytes(method.as_bytes()).context("invalid HTTP method")?;
        let mut request = self.http.request(method, format!("{}{}", self.base_url, path));
        let mut query = Vec::new();
        for pair in params {
            let (key, value) = pair
                .split_once('=')
                .ok_or_else(|| anyhow!("invalid --param '{}'; expected KEY=VALUE", pair))?;
            query.push((key.trim(), value));
        }
        if !query.is_empty() {
            request = request.query(&query);
        }
        for header in headers {
            let (name, value) = header
                .split_once(':')
                .ok_or_else(|| anyhow!("invalid --header '{}'; expected NAME:VALUE", header))?;
            request = request.header(name.trim(), value.trim());
        }
        if let Some(data) = data {
            request = request
                .header("Content-Type", "application/json")
                .body(data);
        }

        let response = request
            .send()
            .await
            .with_context(|| format!("request Plume at {}", self.base_url))?;
        let status = response.status();
        let body = response.text().await.context("read API response")?;
        println!("HTTP {}", status);
        if !body.is_empty() {
            println!("{}", body);
        }
        Ok(())
    }

    async fn chat(&self, request: &ChatRequest, prompt: &mut Prompt) -> Result<String> {
        let response = self
            .http
            .post(format!("{}/api/chat", self.base_url))
            .header("Accept", "text/event-stream")
            .json(request)
            .send()
            .await
            .with_context(|| format!("connect to {}", self.base_url))?;
        let response = self.checked(response).await?;
        let mut stream = response.bytes_stream();
        let mut buffer = String::new();
        let mut answer = String::new();

        print!("\n");
        while let Some(chunk) = stream.next().await {
            buffer.push_str(&String::from_utf8_lossy(&chunk.context("read chat stream")?));
            while let Some(frame) = take_frame(&mut buffer) {
                handle_frame(self, prompt, &frame, &mut answer).await?;
            }
        }
        if !buffer.trim().is_empty() {
            handle_frame(self, prompt, &buffer, &mut answer).await?;
        }
        if !answer.is_empty() && !answer.ends_with('\n') {
            println!();
        }
        Ok(answer)
    }
}

#[derive(Deserialize)]
struct Health {
    status: String,
}

#[derive(Deserialize)]
struct Workspace {
    root: String,
}

#[derive(Deserialize)]
struct WorkspaceUpdate {
    ok: bool,
    root: String,
}

#[derive(Serialize)]
struct WorkspaceRequest<'a> {
    root: &'a str,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Model {
    id: String,
    name: String,
    provider: String,
    #[serde(default)]
    free: bool,
    #[serde(default)]
    tool_call: bool,
}

#[derive(Clone, Serialize)]
struct HistoryMessage {
    role: String,
    content: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ChatRequest<'a> {
    message: &'a str,
    model: &'a str,
    mode: &'a str,
    history: &'a [HistoryMessage],
    permissions: &'a str,
    user_id: &'a str,
}

#[derive(Deserialize)]
struct ChatEvent {
    content: Option<String>,
    trying: Option<Value>,
    agent_progress: Option<AgentProgress>,
    tool_call: Option<ToolCall>,
    file_saved: Option<SavedFile>,
    permission: Option<PermissionRequest>,
    decision: Option<Decision>,
    error: Option<String>,
    agent_incomplete: Option<bool>,
}

#[derive(Deserialize)]
struct AgentProgress {
    round: Option<Value>,
    tools: Option<Vec<String>>,
}

#[derive(Deserialize)]
struct ToolCall {
    name: String,
    input: String,
}

#[derive(Deserialize)]
struct SavedFile {
    path: String,
}

#[derive(Deserialize)]
struct PermissionRequest {
    id: String,
    tool: String,
    input: String,
}

#[derive(Deserialize)]
struct Decision {
    id: String,
    question: String,
    options: Vec<DecisionOption>,
}

#[derive(Deserialize)]
struct DecisionOption {
    id: String,
    label: Option<String>,
}

#[derive(Serialize)]
struct PermissionAnswer<'a> {
    id: &'a str,
    action: &'a str,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct DecisionAnswer<'a> {
    id: &'a str,
    option_id: &'a str,
}

struct Prompt {
    input: BufReader<Stdin>,
}

impl Prompt {
    fn new() -> Self {
        Self {
            input: BufReader::new(tokio::io::stdin()),
        }
    }

    async fn ask(&mut self, label: &str) -> Result<Option<String>> {
        print!("{}", label);
        std::io::stdout().flush()?;
        let mut answer = String::new();
        if self.input.read_line(&mut answer).await? == 0 {
            return Ok(None);
        }
        Ok(Some(answer.trim().to_owned()))
    }
}

fn take_frame(buffer: &mut String) -> Option<String> {
    let lf = buffer.find("\n\n").map(|index| (index, 2));
    let crlf = buffer.find("\r\n\r\n").map(|index| (index, 4));
    let (index, width) = match (lf, crlf) {
        (Some(left), Some(right)) if right.0 < left.0 => right,
        (Some(left), _) => left,
        (_, Some(right)) => right,
        (None, None) => return None,
    };
    let frame = buffer[..index].to_owned();
    buffer.drain(..index + width);
    Some(frame)
}

async fn handle_frame(
    client: &ApiClient,
    prompt: &mut Prompt,
    frame: &str,
    answer: &mut String,
) -> Result<()> {
    let data = frame
        .lines()
        .filter_map(|line| line.strip_prefix("data:"))
        .map(str::trim_start)
        .collect::<Vec<_>>()
        .join("\n");
    if data.is_empty() || data == "[DONE]" {
        return Ok(());
    }
    let event = match serde_json::from_str::<ChatEvent>(&data) {
        Ok(event) => event,
        Err(_) => return Ok(()),
    };

    if let Some(content) = event.content {
        answer.push_str(&content);
        print!("{}", content);
        std::io::stdout().flush()?;
    } else if let Some(trying) = event.trying {
        eprintln!("\n[model] {}", trying);
    } else if let Some(progress) = event.agent_progress {
        let round = progress.round.map(|value| value.to_string()).unwrap_or_default();
        let tools = progress.tools.unwrap_or_default().join(", ");
        eprintln!("\n[agent] round {}{}", round, if tools.is_empty() { String::new() } else { format!(" · {}", tools) });
    } else if let Some(tool) = event.tool_call {
        eprintln!("\n[tool] {}: {}", tool.name, tool.input.lines().next().unwrap_or_default());
    } else if let Some(saved) = event.file_saved {
        eprintln!("\n[saved] {}", saved.path);
    } else if let Some(permission) = event.permission {
        eprintln!("\nPermission required for {}: {}", permission.tool, permission.input);
        let choice = prompt
            .ask("Allow? [y] once / [a] always this session / [n] deny: ")
            .await?
            .unwrap_or_default()
            .to_lowercase();
        let action = match choice.as_str() {
            "y" | "yes" | "allow" => "allow",
            "a" | "always" => "always",
            _ => "deny",
        };
        client.answer_permission(&permission.id, action).await?;
    } else if let Some(decision) = event.decision {
        eprintln!("\n{}", decision.question);
        for (index, option) in decision.options.iter().enumerate() {
            eprintln!("  {}. {}", index + 1, option.label.as_deref().unwrap_or(&option.id));
        }
        let choice = prompt.ask("Choose an option number: ").await?.unwrap_or_default();
        let selected = choice
            .parse::<usize>()
            .ok()
            .and_then(|index| index.checked_sub(1))
            .and_then(|index| decision.options.get(index));
        if let Some(option) = selected {
            client.answer_decision(&decision.id, &option.id).await?;
        } else {
            eprintln!("Invalid choice; denying the pending decision.");
            client.answer_decision(&decision.id, "").await?;
        }
    } else if let Some(error) = event.error {
        eprintln!("\nPlume error: {}", error);
    } else if event.agent_incomplete == Some(true) {
        eprintln!("\n[agent] Task needs further verification.");
    }
    Ok(())
}

async fn select_workspace(client: &ApiClient, path: Option<PathBuf>) -> Result<()> {
    let Some(path) = path else { return Ok(()) };
    let root = path
        .canonicalize()
        .with_context(|| format!("workspace folder does not exist: {}", path.display()))?;
    if !root.is_dir() {
        bail!("workspace path is not a folder: {}", root.display());
    }
    let result = client
        .set_workspace(&root.to_string_lossy())
        .await?;
    if !result.ok {
        bail!("backend did not accept the workspace folder");
    }
    println!("Workspace: {}", result.root);
    Ok(())
}

async fn doctor(client: &ApiClient) -> Result<()> {
    let health = client.health().await?;
    if health.status != "ok" {
        bail!("Plume backend responded but is not healthy");
    }
    let workspace = client.workspace().await.ok();
    println!("Plume backend: {} ({})", health.status, client.base_url);
    println!(
        "Workspace: {}",
        workspace
            .map(|value| value.root)
            .filter(|root| !root.is_empty())
            .unwrap_or_else(|| "not selected".to_owned())
    );
    Ok(())
}

fn debug_agents() {
    for (id, description) in commands::agent_roles() {
        println!("{:<12} {}", id, description);
    }
}

fn serve_backend() -> Result<()> {
    let root = framework::repo_root()?;
    let status = services::backend_command(&root)
        .status()
        .context("start Plume backend")?;
    if !status.success() {
        bail!("Plume backend exited with status {:?}", status);
    }
    Ok(())
}

async fn service_start(client: &ApiClient) -> Result<()> {
    if client.health().await.is_ok() {
        println!("Plume backend is already running at {}", client.base_url);
        return Ok(());
    }
    if let Some(pid) = services::read_pid() {
        if services::process_is_running(pid) {
            println!("Plume backend is starting (PID {}).", pid);
            return Ok(());
        }
    }

    let root = framework::repo_root()?;
    let log = File::create(services::log_path()).context("create backend log")?;
    let error_log = log.try_clone().context("open backend error log")?;
    let child = services::backend_command(&root)
        .stdin(Stdio::null())
        .stdout(Stdio::from(log))
        .stderr(Stdio::from(error_log))
        .spawn()
        .context("start Plume backend in the background")?;
    fs::write(services::pid_path(), child.id().to_string()).context("write backend PID file")?;
    println!("Started Plume backend (PID {}).", child.id());
    println!("Log: {}", services::log_path().display());
    Ok(())
}

async fn service_status(client: &ApiClient) -> Result<()> {
    if client.health().await.is_ok() {
        println!("Plume backend is healthy at {}", client.base_url);
        return Ok(());
    }
    if let Some(pid) = services::read_pid().filter(|pid| services::process_is_running(*pid)) {
        println!("Plume backend process is running (PID {}), but the API is not ready.", pid);
        println!("Log: {}", services::log_path().display());
    } else {
        println!("Plume backend is not running.");
    }
    Ok(())
}

fn service_stop() -> Result<()> {
    let Some(pid) = services::read_pid() else {
        println!("No Plume CLI backend process is recorded.");
        return Ok(());
    };
    if !services::process_is_running(pid) {
        let _ = fs::remove_file(services::pid_path());
        println!("Plume backend is already stopped.");
        return Ok(());
    }
    services::terminate(pid)?;
    let _ = fs::remove_file(services::pid_path());
    println!("Stopped Plume backend (PID {}).", pid);
    Ok(())
}

async fn service_restart(client: &ApiClient) -> Result<()> {
    service_stop()?;
    service_start(client).await
}

async fn list_models(client: &ApiClient, query: Option<String>) -> Result<()> {
    let mut models = client.models().await?;
    let normalized = query.unwrap_or_default();
    let normalized = normalized.trim().to_lowercase();
    models.retain(|model| {
        normalized.is_empty()
            || format!("{} {} {}", model.id, model.name, model.provider)
                .to_lowercase()
                .contains(&normalized)
    });
    models.sort_by(|left, right| {
        left.provider
            .cmp(&right.provider)
            .then_with(|| left.id.cmp(&right.id))
    });

    if models.is_empty() {
        println!(
            "{}",
            if normalized.is_empty() {
                "No models are currently available.".to_owned()
            } else {
                format!("No models matched \"{}\".", normalized)
            }
        );
        return Ok(());
    }
    println!("{} model{} available", models.len(), if models.len() == 1 { "" } else { "s" });
    for model in models {
        let mut flags = Vec::new();
        if model.free { flags.push("free"); }
        if model.tool_call { flags.push("tools"); }
        let suffix = if flags.is_empty() {
            String::new()
        } else {
            format!(" · {}", flags.join(", "))
        };
        println!("  {}\n    {} · {}{}", model.id, model.name, model.provider, suffix);
    }
    Ok(())
}

async fn run_chat(
    client: &ApiClient,
    prompt: &mut Prompt,
    message: &str,
    settings: &Settings,
    history: &[HistoryMessage],
) -> Result<String> {
    let request = ChatRequest {
        message,
        model: &settings.model,
        mode: settings.mode.as_str(),
        history,
        permissions: settings.permissions.as_str(),
        user_id: "plume-cli",
    };
    client.chat(&request, prompt).await
}

fn print_interactive_help() {
    println!("\nCommands: /help, /model <id>, /mode <mode>, /workspace <path>, /clear, /exit");
    println!("Modes: chat, agent, code, debug, plan, build, test, refactor, git\n");
}

async fn interactive_chat(client: &ApiClient, mut settings: Settings) -> Result<()> {
    let mut prompt = Prompt::new();
    let mut history = Vec::new();
    println!(
        "Plume CLI {} · {} · {}\nType /help for commands.",
        env!("CARGO_PKG_VERSION"),
        settings.mode.as_str(),
        settings.model
    );

    loop {
        let Some(input) = prompt.ask("you> ").await? else { break };
        let input = input.trim();
        if input.is_empty() { continue; }
        if ["/exit", "/quit", "exit"].contains(&input) { break; }
        if input == "/help" { print_interactive_help(); continue; }
        if input == "/clear" { history.clear(); println!("Conversation history cleared."); continue; }
        if let Some(model) = input.strip_prefix("/model ") {
            settings.model = if model.trim().is_empty() { "auto" } else { model.trim() }.to_owned();
            println!("Model: {}", settings.model);
            continue;
        }
        if let Some(mode) = input.strip_prefix("/mode ") {
            if let Some(mode) = Mode::parse(mode.trim()) {
                settings.mode = mode;
                println!("Mode: {}", settings.mode.as_str());
            } else {
                eprintln!("Unknown mode. Use /help to list supported modes.");
            }
            continue;
        }
        if let Some(path) = input.strip_prefix("/workspace ") {
            if let Err(error) = select_workspace(client, Some(PathBuf::from(path.trim().trim_matches('"')))).await {
                eprintln!("Workspace error: {:#}", error);
            }
            continue;
        }

        match run_chat(client, &mut prompt, input, &settings, &history).await {
            Ok(answer) if !answer.is_empty() => {
                history.push(HistoryMessage { role: "user".to_owned(), content: input.to_owned() });
                history.push(HistoryMessage { role: "assistant".to_owned(), content: answer });
            }
            Ok(_) => {}
            Err(error) => eprintln!("\nPlume error: {:#}", error),
        }
    }
    Ok(())
}

#[tokio::main]
async fn main() -> Result<()> {
    let cli = Cli::parse();
    let base_url = cli
        .api_url
        .or_else(|| std::env::var("PLUME_API_URL").ok())
        .unwrap_or_else(|| "http://127.0.0.1:3001".to_owned());
    let client = ApiClient::new(base_url)?;

    match cli.command {
        Some(Command::Api { method, path, data, header, param }) => {
            client.raw_api(&method, &path, data, &header, &param).await
        }
        Some(Command::Debug { command: DebugCommand::Agents }) => {
            debug_agents();
            Ok(())
        }
        Some(Command::Serve) => serve_backend(),
        Some(Command::Service { command }) => match command {
            ServiceCommand::Start => service_start(&client).await,
            ServiceCommand::Restart => service_restart(&client).await,
            ServiceCommand::Status => service_status(&client).await,
            ServiceCommand::Stop => service_stop(),
        },
        Some(Command::Doctor) => doctor(&client).await,
        Some(Command::Models { query }) => list_models(&client, query).await,
        Some(Command::Chat { message }) => {
            select_workspace(&client, cli.workspace).await?;
            let settings = Settings {
                model: cli.model.unwrap_or_else(|| "auto".to_owned()),
                mode: cli.mode.unwrap_or(Mode::Chat),
                permissions: cli.permissions.unwrap_or(PermissionMode::Ask),
            };
            if message.is_empty() {
                interactive_chat(&client, settings).await
            } else {
                let mut prompt = Prompt::new();
                run_chat(&client, &mut prompt, &message.join(" "), &settings, &[])
                    .await
                    .map(|_| ())
            }
        }
        None => {
            select_workspace(&client, cli.workspace).await?;
            interactive_chat(
                &client,
                Settings {
                    model: cli.model.unwrap_or_else(|| "auto".to_owned()),
                    mode: cli.mode.unwrap_or(Mode::Chat),
                    permissions: cli.permissions.unwrap_or(PermissionMode::Ask),
                },
            )
            .await
        }
    }
}

#[derive(Subcommand)]
enum ServiceCommand {
    #[command(about = "Start the backend in the background")]
    Start,
    #[command(about = "Restart the background backend")]
    Restart,
    #[command(about = "Show backend status")]
    Status,
    #[command(about = "Stop the background backend")]
    Stop,
}