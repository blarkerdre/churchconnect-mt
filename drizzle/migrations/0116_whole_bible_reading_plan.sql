CREATE OR REPLACE FUNCTION public.personal_reading_plan_length(_plan text)
RETURNS integer
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $function$
  SELECT CASE _plan
    WHEN 'proverbs-31' THEN 31
    WHEN 'gospels-30' THEN 30
    WHEN 'psalms-50' THEN 50
    WHEN 'new-testament-90' THEN 90
    WHEN 'whole-bible-365' THEN 365
    ELSE NULL END
$function$;