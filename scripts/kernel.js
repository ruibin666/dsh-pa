import { Core } from '@personal-agent/core';
import { Foreground, modelFromEnvironment } from '@personal-agent/foreground';
import { startGateway } from '@personal-agent/gateway';

export async function startKernel({ home, accountId, botId, port = 0, model, foreground: options } = {}) {
  // Composition entry only: business scheduling belongs to Foreground, not HTTP.
  const provider = model ?? await modelFromEnvironment();
  const core = new Core({ home, accountId, botId });
  core.registerContext('desktop-profile', () => { const profile = core.desktopProfile(); return [profile.botDescription, profile.customInstructions].filter(Boolean).join('\n'); });
  const foreground = new Foreground(core, provider, options);
  let gateway;
  try {
    gateway = await startGateway(core, { port, health: () => ({ ready: !foreground.error, model: provider.name }) });
    foreground.start();
  } catch (error) { await foreground.stop(); core.close(); throw error; }
  return { core, foreground, gateway, async close() {
    gateway.quiesce();
    try { await foreground.stop(); await gateway.close(); }
    finally { core.close(); }
  } };
}
