export function createLocalRestoreTransport(functions) {
  return async (data, options = {}) => {
    const binary = data.action === 'range';
    const response = await functions.fetch('/restoreLocalBackup', {
      method:'POST',headers:{'Content-Type':'application/json'},
      signal:options.signal,
      body:JSON.stringify({...data,action:binary ? 'range_binary' : data.action})
    });
    if (!response.ok) {
      const body = await response.json().catch(()=>({}));
      const error = new Error(body.error || 'Falha na transferência do backup');
      error.response={status:response.status,headers:{'retry-after':response.headers.get('Retry-After')}};
      throw error;
    }
    if (binary && response.headers.get('Content-Type')?.includes('application/octet-stream')) {
      return {data:{success:true,bytes:new Uint8Array(await response.arrayBuffer()),etag:response.headers.get('X-Backup-Etag')}};
    }
    return {data:await response.json()};
  };
}
