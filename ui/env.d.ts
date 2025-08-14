interface ImportMetaEnv {
    readonly VITE_BACKEND_HOST: string;
    readonly VITE_USE_SSL: boolean;
  }
  
  interface ImportMeta {
    readonly env: ImportMetaEnv;
  }