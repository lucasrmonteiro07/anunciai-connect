-- Tabela de keepalive para evitar suspensão do projeto no plano gratuito
-- Supabase pausa projetos sem atividade por 7 dias; o hook no frontend faz um ping a cada 7 dias.

CREATE TABLE IF NOT EXISTS public.keepalive (
  id        integer PRIMARY KEY DEFAULT 1,
  pinged_at timestamptz NOT NULL DEFAULT now(),
  ping_count bigint NOT NULL DEFAULT 0,
  CONSTRAINT single_row CHECK (id = 1)
);

INSERT INTO public.keepalive (id, pinged_at, ping_count)
VALUES (1, now(), 0)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.keepalive ENABLE ROW LEVEL SECURITY;

-- Leitura pública (sem autenticação) para que o hook possa verificar a última data
CREATE POLICY "keepalive_select" ON public.keepalive
  FOR SELECT USING (true);

-- Função SECURITY DEFINER para atualizar sem precisar de RLS de escrita pública
CREATE OR REPLACE FUNCTION public.ping_keepalive()
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.keepalive
  SET pinged_at  = now(),
      ping_count = ping_count + 1
  WHERE id = 1;
  RETURN now();
END;
$$;

GRANT EXECUTE ON FUNCTION public.ping_keepalive() TO anon;
GRANT EXECUTE ON FUNCTION public.ping_keepalive() TO authenticated;
