-- LOCAL TEST DB ONLY: minimal stand-in for hosted Realtime (no websocket server).
CREATE SCHEMA IF NOT EXISTS realtime;
CREATE TABLE IF NOT EXISTS realtime.messages(id bigserial, topic text, event text, payload jsonb, private boolean);
CREATE OR REPLACE FUNCTION realtime.topic() RETURNS text LANGUAGE sql STABLE AS $$ SELECT current_setting('realtime.topic',true) $$;
CREATE OR REPLACE FUNCTION realtime.send(payload jsonb,event text,topic text,private boolean DEFAULT true) RETURNS void LANGUAGE sql AS $$ INSERT INTO realtime.messages(topic,event,payload,private) VALUES(topic,event,payload,private) $$;
ALTER TABLE realtime.messages ENABLE ROW LEVEL SECURITY;
GRANT USAGE ON SCHEMA realtime TO authenticated, anon;
GRANT SELECT ON realtime.messages TO authenticated;
GRANT EXECUTE ON FUNCTION realtime.topic() TO authenticated, anon;