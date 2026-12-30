-- Corrige le message de notification dans activate_chariow_payment pour les recharges de crédits (p_plan_code = 'credits')
-- où v_new_expires peut être NULL sur un compte Initié.
CREATE OR REPLACE FUNCTION public.activate_chariow_payment(
  p_user_id UUID,
  p_provider_tx_id TEXT,
  p_checkout_ref TEXT,
  p_plan_code TEXT,
  p_billing_cycle TEXT,
  p_paid_amount_xof INTEGER,
  p_duration_days INTEGER,
  p_credits_granted INTEGER,
  p_raw_payload JSONB DEFAULT '{}'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing_status TEXT;
  v_old_plan TEXT;
  v_old_expires TIMESTAMPTZ;
  v_old_rank INTEGER;
  v_new_rank INTEGER;
  v_target_plan TEXT;
  v_new_expires TIMESTAMPTZ;
  v_notif_title TEXT;
  v_notif_message TEXT;
BEGIN
  SELECT status INTO v_existing_status
  FROM public.payments
  WHERE provider = 'chariow' AND provider_transaction_id = p_provider_tx_id
  LIMIT 1;

  IF v_existing_status = 'completed' THEN
    RETURN jsonb_build_object('status', 'already_processed', 'provider_tx_id', p_provider_tx_id);
  END IF;

  SELECT COALESCE(plan, 'gratuit'), plan_expires_at
  INTO v_old_plan, v_old_expires
  FROM public.profiles
  WHERE id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profil introuvable pour user_id=%', p_user_id;
  END IF;

  PERFORM set_config('app.dawjang_billing_bypass', 'on', true);

  IF p_plan_code = 'credits' THEN
    UPDATE public.profiles
    SET
      credits = COALESCE(credits, 0) + GREATEST(0, p_credits_granted),
      plan_updated_at = now()
    WHERE id = p_user_id;

    v_target_plan := v_old_plan;
    v_new_expires := v_old_expires;
    v_notif_title := 'Crédits IA ajoutés';
    v_notif_message := format('+%s crédits IA ont été crédités sur votre compte DawJang.', GREATEST(0, p_credits_granted));
  ELSE
    v_old_rank := CASE LOWER(COALESCE(v_old_plan, 'gratuit'))
      WHEN 'napoleon' THEN 2 WHEN 'major' THEN 2
      WHEN 'taoiste' THEN 1 WHEN 'pro' THEN 1 WHEN 'premium' THEN 1
      ELSE 0
    END;
    v_new_rank := CASE LOWER(COALESCE(p_plan_code, 'gratuit'))
      WHEN 'napoleon' THEN 2 WHEN 'major' THEN 2
      WHEN 'taoiste' THEN 1 WHEN 'pro' THEN 1 WHEN 'premium' THEN 1
      ELSE 0
    END;

    IF v_old_expires IS NOT NULL AND v_old_expires > now() THEN
      IF v_new_rank = v_old_rank THEN
        v_target_plan := LOWER(p_plan_code);
        v_new_expires := v_old_expires + make_interval(days => GREATEST(1, p_duration_days));
      ELSIF v_new_rank > v_old_rank THEN
        v_target_plan := LOWER(p_plan_code);
        v_new_expires := now() + make_interval(days => GREATEST(1, p_duration_days));
      ELSE
        v_target_plan := v_old_plan;
        v_new_expires := v_old_expires;
      END IF;
    ELSE
      v_target_plan := LOWER(p_plan_code);
      v_new_expires := now() + make_interval(days => GREATEST(1, p_duration_days));
    END IF;

    UPDATE public.profiles
    SET
      plan = v_target_plan,
      plan_expires_at = v_new_expires,
      plan_updated_at = now(),
      credits = COALESCE(credits, 0) + GREATEST(0, p_credits_granted)
    WHERE id = p_user_id;

    v_notif_title := 'Abonnement DawJang activé';
    v_notif_message := format(
      'Votre formule %s est active jusqu''au %s.',
      UPPER(v_target_plan),
      to_char(v_new_expires, 'DD/MM/YYYY')
    );
  END IF;

  IF p_checkout_ref IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.payments WHERE checkout_ref = p_checkout_ref
  ) THEN
    UPDATE public.payments
    SET
      provider_transaction_id = p_provider_tx_id,
      paid_amount_xof = p_paid_amount_xof,
      status = 'completed',
      raw_payload = p_raw_payload,
      completed_at = now()
    WHERE checkout_ref = p_checkout_ref;
  ELSE
    INSERT INTO public.payments (
      user_id, provider, provider_transaction_id, checkout_ref,
      plan_code, billing_cycle, expected_amount_xof, paid_amount_xof,
      credits_granted, duration_days, status, raw_payload, completed_at
    )
    VALUES (
      p_user_id, 'chariow', p_provider_tx_id, p_checkout_ref,
      LOWER(p_plan_code), COALESCE(p_billing_cycle, 'monthly'),
      p_paid_amount_xof, p_paid_amount_xof,
      GREATEST(0, p_credits_granted), GREATEST(0, p_duration_days),
      'completed', p_raw_payload, now()
    );
  END IF;

  INSERT INTO public.notifications (user_id, title, message, type, category, link, action_label, read)
  VALUES (
    p_user_id,
    v_notif_title,
    v_notif_message,
    'success',
    'system',
    '/subscription',
    'Voir ma souscription',
    false
  );

  RETURN jsonb_build_object(
    'status', 'activated',
    'plan', v_target_plan,
    'plan_expires_at', v_new_expires,
    'provider_tx_id', p_provider_tx_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.activate_chariow_payment(UUID, TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER, INTEGER, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.activate_chariow_payment(UUID, TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER, INTEGER, JSONB) TO service_role;
