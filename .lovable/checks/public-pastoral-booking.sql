BEGIN;
DO $$
DECLARE t uuid; pastor uuid; cid uuid:=gen_random_uuid(); aid uuid; slots timestamptz[]; n integer;
BEGIN
 SELECT id INTO t FROM public.tenants WHERE slug='demo-test';
 SELECT pastor_user_id INTO pastor FROM public.pastor_availability WHERE tenant_id=t AND NOT unavailable LIMIT 1;
 SELECT array_agg(s.starts_at ORDER BY s.starts_at) INTO slots FROM public.pastor_slots_internal(t,current_date,current_date+14) s WHERE s.pastor_user_id=pastor;
 IF array_length(slots,1)<3 THEN RAISE EXCEPTION 'Test needs three available slots'; END IF;
 INSERT INTO public.pastoral_booking_checks(id,tenant_id,name,email,phone,secret_hash,email_code_hash,phone_code_hash) VALUES(cid,t,'Preview booking trial','preview-trial@example.invalid','+447700900999','secret-hash','email-code-hash','phone-code-hash');
 IF public.verify_pastoral_booking_check(cid,'secret-hash','wrong','phone-code-hash') THEN RAISE EXCEPTION 'Wrong email accepted'; END IF;
 IF public.verify_pastoral_booking_check(cid,'secret-hash','email-code-hash','wrong') THEN RAISE EXCEPTION 'Wrong phone accepted'; END IF;
 BEGIN PERFORM public.reserve_public_pastoral_appointment(cid,'secret-hash',pastor,slots[1],'video','Preview check'); RAISE EXCEPTION 'Unverified booking accepted';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM='Unverified booking accepted' THEN RAISE; END IF; END;
 IF NOT public.verify_pastoral_booking_check(cid,'secret-hash','email-code-hash','phone-code-hash') THEN RAISE EXCEPTION 'Correct codes refused'; END IF;
 aid:=public.reserve_public_pastoral_appointment(cid,'secret-hash',pastor,slots[1],'video','Preview check');
 IF NOT EXISTS(SELECT 1 FROM public.pastoral_public_appointments WHERE id=aid AND member_id IS NULL AND video_link ~ '^https://meet.jit.si/Pastoral-[0-9a-f]{32}$') THEN RAISE EXCEPTION 'Guest or meeting link incorrect'; END IF;
 IF EXISTS(SELECT 1 FROM public.pastor_slots_internal(t,current_date,current_date+14) s WHERE s.pastor_user_id=pastor AND s.starts_at=slots[1]) THEN RAISE EXCEPTION 'Booked slot remains available'; END IF;
 BEGIN PERFORM public.reserve_public_pastoral_appointment(cid,'secret-hash',pastor,slots[1],'video','Preview check'); RAISE EXCEPTION 'Double booking accepted'; EXCEPTION WHEN OTHERS THEN IF SQLERRM='Double booking accepted' THEN RAISE; END IF; END;
 PERFORM public.reserve_public_pastoral_appointment(cid,'secret-hash',pastor,slots[2],'physical','Preview check');
 BEGIN PERFORM public.reserve_public_pastoral_appointment(cid,'secret-hash',pastor,slots[3],'video','Preview check'); RAISE EXCEPTION 'Third upcoming appointment accepted'; EXCEPTION WHEN OTHERS THEN IF SQLERRM='Third upcoming appointment accepted' THEN RAISE; END IF; END;
 BEGIN PERFORM public.cancel_verified_pastoral_appointment(cid,'wrong-secret',aid); RAISE EXCEPTION 'Wrong secret cancelled booking'; EXCEPTION WHEN OTHERS THEN IF SQLERRM='Wrong secret cancelled booking' THEN RAISE; END IF; END;
 PERFORM public.cancel_verified_pastoral_appointment(cid,'secret-hash',aid);
 IF NOT EXISTS(SELECT 1 FROM public.pastor_slots_internal(t,current_date,current_date+14) s WHERE s.pastor_user_id=pastor AND s.starts_at=slots[1]) THEN RAISE EXCEPTION 'Cancelled slot not freed'; END IF;
 IF has_table_privilege('anon','public.pastoral_public_appointments','SELECT') OR has_table_privilege('authenticated','public.pastoral_booking_checks','SELECT') THEN RAISE EXCEPTION 'Private data exposed'; END IF;
 IF has_function_privilege('anon','public.reserve_public_pastoral_appointment(uuid,text,uuid,timestamptz,text,text)','EXECUTE') OR has_function_privilege('authenticated','public.verify_pastoral_booking_check(uuid,text,text,text)','EXECUTE') THEN RAISE EXCEPTION 'Internal RPC exposed'; END IF;
END $$;
ROLLBACK;
