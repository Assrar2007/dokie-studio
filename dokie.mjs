const ENDPOINT = 'https://mcp.dokie.ai/mcp';

function decodeResponse(text) {
  const events = text.split(/\r?\n\r?\n/);
  for (const event of events.reverse()) {
    const payload = event.split(/\r?\n/).filter(line => line.startsWith('data:')).map(line => line.slice(5).trim()).join('\n');
    if (payload) return JSON.parse(payload);
  }
  return JSON.parse(text);
}

async function request(method, params, sessionId) {
  const token = process.env.DOKIE_MCP_TOKEN;
  if (!token) throw new Error('Dokie credential is unavailable. Restart the app with start.ps1 after configuring the global MCP credential.');
  const response = await fetch(ENDPOINT, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(120000),
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      'MCP-Protocol-Version': '2025-03-26',
      ...(sessionId ? {'Mcp-Session-Id': sessionId} : {})
    },
    body: JSON.stringify({jsonrpc: '2.0', id: crypto.randomUUID(), method, params})
  });
  if (!response.ok) throw new Error(`Dokie returned HTTP ${response.status}. Check the credential and account access.`);
  const data = decodeResponse(await response.text());
  if (data.error) throw new Error(data.error.message || 'Dokie could not complete the request.');
  return {data: data.result, sessionId: response.headers.get('mcp-session-id') || sessionId};
}

export async function callDokie(name, args) {
  if (!['create_ppt','create_image','get_project_status','reply_dokie'].includes(name)) throw new Error('Unsupported Dokie tool.');
  const init = await request('initialize', {protocolVersion:'2025-03-26', capabilities:{}, clientInfo:{name:'deck-studio',version:'0.1.0'}});
  const call = await request('tools/call', {name,arguments:args}, init.sessionId);
  if (call.data?.isError) throw new Error(call.data.content?.filter(x=>x.type==='text').map(x=>x.text).join('\n') || 'Dokie could not complete the request.');
  const texts = call.data?.content?.filter(x=>x.type==='text').map(x=>x.text) || [];
  return {structured:call.data?.structuredContent || null, messages:texts.map(x=>{try{return JSON.parse(x);}catch{return x;}})};
}

export function dokieConfigured() { return Boolean(process.env.DOKIE_MCP_TOKEN); }
export async function probeDokie() {
  const init = await request('initialize', {protocolVersion:'2025-03-26', capabilities:{}, clientInfo:{name:'deck-studio',version:'0.1.0'}});
  const list = await request('tools/list', {}, init.sessionId);
  const names = (list.data?.tools || []).map(tool => tool.name);
  return {server:init.data?.serverInfo?.name || 'dokie',version:init.data?.serverInfo?.version || null,tools:names};
}
