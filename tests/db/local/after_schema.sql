-- Mirrors the hosted signup trigger on auth.users (exists in production, outside the public dump).
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.genesis_profile_signup();
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;