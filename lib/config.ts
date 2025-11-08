export function getServerEnv() {
  const PRINT_API_URL = process.env.PRINT_API_URL || '';
  const PRINT_API_TOKEN = process.env.PRINT_API_TOKEN || '';
  const PRINT_PROXY_TIMEOUT_MS = parseInt(process.env.PRINT_PROXY_TIMEOUT_MS || '10000', 10);
  const missing = ['PRINT_API_URL','PRINT_API_TOKEN'].filter(k => !(process.env as any)[k]);
  return { PRINT_API_URL, PRINT_API_TOKEN, PRINT_PROXY_TIMEOUT_MS, missing };
}
