/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Endereço do conector MCP mostrado em Configurações; padrão `${origin}/api/mcp`. */
  readonly VITE_MCP_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
