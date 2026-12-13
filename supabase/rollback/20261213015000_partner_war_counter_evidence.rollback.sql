BEGIN;
DROP FUNCTION IF EXISTS public.get_partner_war_counter_evidence(text[],integer,text,integer[],integer,text);
DROP FUNCTION IF EXISTS public.partner_war_counter_board_conflict(uuid,text,text);
NOTIFY pgrst, 'reload schema';
COMMIT;
