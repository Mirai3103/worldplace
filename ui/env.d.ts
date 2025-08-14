interface ImportMetaEnv {
    readonly VITE_BACKEND_HOST: string;
    readonly VITE_USE_SSL: string;
  }
  
  interface ImportMeta {
    readonly env: ImportMetaEnv;
  }