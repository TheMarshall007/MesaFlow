import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({command})=>({
  root:'client',
  base:command==='build'?'/react/':'/',
  publicDir:false,
  plugins:[react()],
  server:{
    host:'127.0.0.1',
    port:5173,
    strictPort:true,
    proxy:{
      '/api':{target:'http://127.0.0.1:4173'},
      '/images':{target:'http://127.0.0.1:4173'},
      '/vendor':{target:'http://127.0.0.1:4173'},
      '/uploads':{target:'http://127.0.0.1:4173'},
      '/styles.css':{target:'http://127.0.0.1:4173'},
      '/features':{target:'http://127.0.0.1:4173'}
    }
  },
  build:{
    outDir:'../public/react',
    emptyOutDir:true,
    cssMinify:false
  }
}));
