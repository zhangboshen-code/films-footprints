/* Link the lake reflection and main-camera programs before requesting uniforms. */
window.prepareHarborPrograms=async function prepareHarborPrograms(world,signal){
  const renderer=world.renderer,gl=renderer.getContext();
  const ext=gl.getExtension('KHR_parallel_shader_compile');
  if(signal.aborted||gl.isContextLost())return;
  const tone=renderer.toneMapping,target=renderer.getRenderTarget(),debug=renderer.debug.checkShaderErrors;
  try{
    // r128's diagnostic queries wait on the driver immediately after link.
    // Check the resulting programs below after the asynchronous work ends.
    renderer.debug.checkShaderErrors=false;
    renderer.setRenderTarget(world.paper.target);
    renderer.compile(world.scene,world.camera,true);
    renderer.toneMapping=THREE.NoToneMapping;
    renderer.setRenderTarget(world.reflectionTarget);
    renderer.compile(world.scene,world.reflectionCamera,true);
    renderer.setRenderTarget(null);
    renderer.compile(world.paper.scene,world.paper.camera,true);
  }finally{
    renderer.setRenderTarget(target);renderer.toneMapping=tone;renderer.debug.checkShaderErrors=debug;
  }
  const pending=new Set(renderer.info.programs.map(p=>p.program));
  const deadline=performance.now()+20000;
  while(pending.size&&!signal.aborted&&!gl.isContextLost()&&performance.now()<deadline){
    const sliceStart=performance.now();
    for(const program of pending){
      if(ext&&!gl.getProgramParameter(program,ext.COMPLETION_STATUS_KHR))continue;
      if(!gl.getProgramParameter(program,gl.LINK_STATUS)){
        const stages=(gl.getAttachedShaders(program)||[]).map(shader=>gl.getShaderInfoLog(shader)).filter(Boolean);
        throw Error(stages.concat(gl.getProgramInfoLog(program)||'Material failed to link').join('\n'));
      }
      pending.delete(program);
      // A WebGL1 driver without the completion extension may block on one
      // link check. Give pointer, keyboard and paint events time between batches.
      if(!ext && performance.now()-sliceStart>=8)break;
    }
    if(pending.size)await new Promise(resolve=>setTimeout(resolve,ext?25:0));
  }
};
