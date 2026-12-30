import wixWindowFrontend from 'wix-window-frontend';
$w.onReady(function(){
  const cfg=wixWindowFrontend.lightbox.getContext();
  const html=$w('#html1');
  if(!cfg)return;
  html.onMessage((event)=>{
    const d=event.data;
    if(!d)return;
    if(d.type==='labret-ready')html.postMessage({type:'labret-config',mode:cfg.mode,
      description:cfg.description,quantity:cfg.quantity,options:cfg.options||[],message:cfg.message});
    if(d.type==='labret-choice'){
      if(cfg.mode==='notice'&&d.choice==='close')wixWindowFrontend.lightbox.close({choice:'close'});
      else if(cfg.mode==='choose'&&d.choice==='none')wixWindowFrontend.lightbox.close({choice:'none'});
      else if(cfg.mode==='choose'&&d.choice==='with'&&(cfg.options||[]).some(v=>v.id===d.variantId))
        wixWindowFrontend.lightbox.close({choice:'with',variantId:d.variantId});
    }
  });
});
