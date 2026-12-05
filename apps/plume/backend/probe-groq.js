require('dotenv').config();
(async () => {
  const key = process.env.GROQ_API_KEY;
  for (let i=0;i<5;i++) {
    const t0=Date.now();
    try {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method:'POST',
        headers:{'Content-Type':'application/json',Authorization:`Bearer ${key}`},
        body: JSON.stringify({model:'openai/gpt-oss-20b',messages:[{role:'user',content:'say OK'}],stream:true,max_tokens:20}),
      });
      let first=null; let n=0;
      if (res.ok) {
        const reader=res.body.getReader(); const dec=new TextDecoder();
        for(;;){ const {done,value}=await reader.read(); if(done)break; if(!first)first=Date.now()-t0; n+=value.length; if(n>50)break; }
      } else {
        const t=await res.text();
        console.log(i, 'HTTP', res.status, t.slice(0,150), 'ms', Date.now()-t0);
        continue;
      }
      console.log(i, 'OK first', first, 'total', Date.now()-t0);
    } catch(e) { console.log(i, 'ERR', e.message); }
    await new Promise(r=>setTimeout(r,200));
  }
})();
