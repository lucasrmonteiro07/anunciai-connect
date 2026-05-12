import { useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/utils/logger';

// Supabase pausa projetos gratuitos após 7 dias sem atividade.
// Fazemos ping a cada 7 dias para garantir que o projeto nunca durma.
const PING_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;
const STORAGE_KEY = 'anunciai_keepalive_ts';

export function useKeepAlive() {
  useEffect(() => {
    const ping = async () => {
      const last = localStorage.getItem(STORAGE_KEY);
      if (last && Date.now() - parseInt(last, 10) < PING_INTERVAL_MS) return;

      try {
        const { error } = await supabase.rpc('ping_keepalive');
        if (error) {
          logger.warn('Keepalive falhou:', error.message);
          return;
        }
        localStorage.setItem(STORAGE_KEY, Date.now().toString());
        logger.log('Keepalive: banco de dados ativo');
      } catch (err) {
        logger.warn('Keepalive erro:', err);
      }
    };

    // Aguarda 5 s para não bloquear o carregamento inicial
    const timer = setTimeout(ping, 5_000);
    return () => clearTimeout(timer);
  }, []);
}
