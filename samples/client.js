// Plume AI Assistant - API Client

const API_BASE = 'http://localhost:3001';

class PlumeClient {
  constructor(baseUrl = API_BASE) {
    this.baseUrl = baseUrl;
  }

  async healthCheck() {
    const response = await fetch(`${this.baseUrl}/api/health`);
    return response.json();
  }

  async getProviders() {
    const response = await fetch(`${this.baseUrl}/api/providers/available`);
    return response.json();
  }

  async getModels(provider) {
    const response = await fetch(`${this.baseUrl}/api/providers/${provider}/models`);
    return response.json();
  }

  async sendMessage(message, options = {}) {
    const { model, history = [], mode = 'chat' } = options;
    
    const response = await fetch(`${this.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, model, history, mode })
    });

    if (!response.ok) {
      throw new Error(`API error: ${response.status}`);
    }

    return response.body.getReader();
  }

  async *streamChat(message, options = {}) {
    const reader = await this.sendMessage(message, options);
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (!line.startsWith('data: ')) continue;
        const data = line.slice(6).trim();
        if (data === '[DONE]') return;

        try {
          const parsed = JSON.parse(data);
          if (parsed.content) yield parsed.content;
          if (parsed.error) throw new Error(parsed.error);
        } catch (e) {
          if (e.message !== 'Unexpected end of JSON input') {
            throw e;
          }
        }
      }
    }
  }

  async searchModels(query) {
    const response = await fetch(`${this.baseUrl}/api/catalog/search?q=${encodeURIComponent(query)}`);
    return response.json();
  }

  async getRecommendations(useCase = 'coding') {
    const response = await fetch(`${this.baseUrl}/api/catalog/recommend?useCase=${useCase}`);
    return response.json();
  }
}

// Export for use
if (typeof module !== 'undefined' && module.exports) {
  module.exports = PlumeClient;
}

// Example usage
async function main() {
  const client = new PlumeClient();
  
  // Check health
  const health = await client.healthCheck();
  console.log('Backend status:', health.status);
  
  // Get providers
  const providers = await client.getProviders();
  console.log('Available providers:', providers.map(p => p.name));
  
  // Stream chat
  for await (const chunk of client.streamChat('Hello!')) {
    process.stdout.write(chunk);
  }
}

main().catch(console.error);
