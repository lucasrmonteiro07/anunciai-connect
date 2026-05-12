import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@14.21.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const logStep = (step: string, details?: unknown) => {
  const detailsStr = details ? ` - ${JSON.stringify(details)}` : '';
  console.log(`[STRIPE-WEBHOOK] ${step}${detailsStr}`);
};

// Busca o user_id pelo email usando a tabela profiles (O(1) com índice)
// Evita o uso de auth.admin.listUsers() que varre todos os usuários
async function findUserIdByEmail(supabaseClient: ReturnType<typeof createClient>, email: string): Promise<string | null> {
  const { data, error } = await supabaseClient
    .from('profiles')
    .select('id')
    .eq('email', email)
    .single();

  if (error || !data) {
    logStep("Usuário não encontrado pelo email", { email, error: error?.message });
    return null;
  }
  return data.id;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseClient = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    { auth: { persistSession: false } }
  );

  try {
    logStep("Webhook recebido");

    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
    if (!stripeKey) throw new Error("STRIPE_SECRET_KEY não configurado");

    const stripe = new Stripe(stripeKey, { apiVersion: "2023-10-16" });
    const webhookSecret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
    if (!webhookSecret) throw new Error("STRIPE_WEBHOOK_SECRET não configurado");

    const body = await req.text();
    const signature = req.headers.get("stripe-signature");
    if (!signature) throw new Error("stripe-signature ausente");

    let event: Stripe.Event;
    try {
      event = stripe.webhooks.constructEvent(body, signature, webhookSecret);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      logStep("Falha na verificação da assinatura", { error: msg });
      return new Response("Webhook signature verification failed", { status: 400 });
    }

    logStep("Processando evento", { type: event.type, id: event.id });

    switch (event.type) {
      case "customer.subscription.created":
      case "customer.subscription.updated":
        await handleSubscriptionChange(event.data.object as Stripe.Subscription, supabaseClient, stripe);
        break;

      case "customer.subscription.deleted":
        await handleSubscriptionCancellation(event.data.object as Stripe.Subscription, supabaseClient, stripe);
        break;

      case "invoice.payment_succeeded":
        logStep("Pagamento confirmado", { invoiceId: (event.data.object as Stripe.Invoice).id });
        break;

      case "invoice.payment_failed":
        logStep("Falha no pagamento", { invoiceId: (event.data.object as Stripe.Invoice).id });
        break;

      default:
        logStep("Evento não tratado", { type: event.type });
    }

    return new Response(JSON.stringify({ received: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logStep("ERRO no webhook", { message: errorMessage });
    return new Response(JSON.stringify({ error: errorMessage }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});

async function resolveCustomerEmail(
  customer: string | Stripe.Customer | Stripe.DeletedCustomer,
  stripe: Stripe
): Promise<string | null> {
  if (typeof customer === 'string') {
    const fetched = await stripe.customers.retrieve(customer);
    if (fetched.deleted) return null;
    return (fetched as Stripe.Customer).email ?? null;
  }
  if ((customer as Stripe.DeletedCustomer).deleted) return null;
  return (customer as Stripe.Customer).email ?? null;
}

async function handleSubscriptionChange(
  subscription: Stripe.Subscription,
  supabaseClient: ReturnType<typeof createClient>,
  stripe: Stripe
) {
  logStep("Alteração de assinatura", {
    subscriptionId: subscription.id,
    customerId: subscription.customer,
    status: subscription.status,
  });

  const email = await resolveCustomerEmail(subscription.customer, stripe);
  if (!email) {
    logStep("Email do cliente não encontrado", { customerId: subscription.customer });
    return;
  }

  const userId = await findUserIdByEmail(supabaseClient, email);
  if (!userId) return;

  const isActive = subscription.status === "active";
  const subscriptionEnd = new Date(subscription.current_period_end * 1000).toISOString();
  const subscriptionStart = new Date(subscription.current_period_start * 1000).toISOString();
  const amount = subscription.items.data[0].price.unit_amount ?? 0;
  const subscriptionTier = amount <= 1490 ? "VIP" : "VIP Premium";

  await supabaseClient.rpc('update_user_vip_status', {
    user_id: userId,
    is_vip: isActive,
    subscription_start: subscriptionStart,
    subscription_end: subscriptionEnd,
    subscription_tier: subscriptionTier,
  });

  logStep("Status VIP atualizado", { userId, email, is_vip: isActive, subscriptionTier });
}

async function handleSubscriptionCancellation(
  subscription: Stripe.Subscription,
  supabaseClient: ReturnType<typeof createClient>,
  stripe: Stripe
) {
  logStep("Cancelamento de assinatura", {
    subscriptionId: subscription.id,
    customerId: subscription.customer,
  });

  const email = await resolveCustomerEmail(subscription.customer, stripe);
  if (!email) return;

  const userId = await findUserIdByEmail(supabaseClient, email);
  if (!userId) return;

  await supabaseClient.rpc('update_user_vip_status', {
    user_id: userId,
    is_vip: false,
    subscription_start: null,
    subscription_end: null,
    subscription_tier: null,
  });

  logStep("Status VIP removido", { userId, email });
}
