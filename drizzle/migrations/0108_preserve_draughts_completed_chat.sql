DO $$
DECLARE original text; changed text;
BEGIN
 original:=pg_get_functiondef('public.draughts_action(text,uuid,uuid,text)'::regprocedure);
 changed:=replace(original,'IF r.status NOT IN (''waiting'',''playing'') OR _body IS NULL','IF r.status=''closed'' OR _body IS NULL');
 IF changed=original THEN RAISE EXCEPTION 'Completed chat preservation failed'; END IF;
 EXECUTE changed;
END $$;