const { providerRegistry } = require("./dist/provider-adapter");
(async () => {
  const available = await providerRegistry.getAvailable();
  console.log("available:", available.map(p => p.id).join(","));
  for (const p of available) {
    try {
      let out = "";
      const t0 = Date.now();
      const r = await p.stream(p.getModels()[0].id, [{role:"user",content:"say OK"}], "reply briefly", (c) => { out += c; });
      console.log(p.id, p.getModels()[0].id, "ttft~", "err=", r.error, "len=", (r.content||out||"").length, "ms=", Date.now()-t0, "snip=", (r.content||out||"").slice(0,80));
    } catch (e) {
      console.log(p.id, "THROW", e.message);
    }
  }
})().catch(e => console.error(e));
