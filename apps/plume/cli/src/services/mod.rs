use anyhow::{bail, Context, Result};
use std::path::{Path, PathBuf};
use std::process::Command;

pub fn backend_command(root: &Path) -> Command {
    let mut command = if cfg!(windows) {
        let mut command = Command::new("cmd");
        command.args(["/C", "npm.cmd", "run", "dev:backend"]);
        command
    } else {
        let mut command = Command::new("npm");
        command.args(["run", "dev:backend"]);
        command
    };
    command.current_dir(root);
    command
}

pub fn pid_path() -> PathBuf {
    std::env::temp_dir().join("plume-code-backend.pid")
}

pub fn log_path() -> PathBuf {
    std::env::temp_dir().join("plume-code-backend.log")
}

pub fn read_pid() -> Option<u32> {
    std::fs::read_to_string(pid_path()).ok()?.trim().parse().ok()
}

pub fn process_is_running(pid: u32) -> bool {
    if cfg!(windows) {
        let filter = format!("PID eq {}", pid);
        Command::new("tasklist")
            .args(["/FI", filter.as_str(), "/FO", "CSV", "/NH"])
            .output()
            .map(|output| String::from_utf8_lossy(&output.stdout).contains(&format!("\"{}\"", pid)))
            .unwrap_or(false)
    } else {
        let pid = pid.to_string();
        Command::new("kill")
            .args(["-0", pid.as_str()])
            .status()
            .map(|status| status.success())
            .unwrap_or(false)
    }
}

pub fn terminate(pid: u32) -> Result<()> {
    let pid = pid.to_string();
    let status = if cfg!(windows) {
        Command::new("taskkill")
            .args(["/PID", pid.as_str(), "/T", "/F"])
            .status()
            .context("stop Plume backend process tree")?
    } else {
        Command::new("kill")
            .args(["-TERM", pid.as_str()])
            .status()
            .context("stop Plume backend process")?
    };
    if !status.success() {
        bail!("failed to stop Plume backend process {}", pid);
    }
    Ok(())
}