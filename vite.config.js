import { defineConfig } from 'vite';
import { cp, mkdir } from 'node:fs/promises';
export default defineConfig({
  base:'./',
  build:{rollupOptions:{output:{manualChunks:{three:['three']}}}},
  plugins:[{
    name:'showcase-runtime',
    async writeBundle(){
      await mkdir('dist/runtime',{recursive:true});
      for(const file of ['ort-wasm-simd-threaded.mjs','ort-wasm-simd-threaded.wasm']){
        await cp('node_modules/onnxruntime-web/dist/'+file,'dist/runtime/'+file);
      }
      await cp('node_modules/three/LICENSE','dist/runtime/Three.js-LICENSE.txt');
    }
  }]
});
