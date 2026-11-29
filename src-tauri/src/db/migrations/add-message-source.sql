-- Add speaker attribution source column to messages
ALTER TABLE messages ADD COLUMN source TEXT DEFAULT 'client';
