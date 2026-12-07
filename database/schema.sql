-- Schema LockerBox, Etapa 10
-- Rulează automat la prima pornire a containerului de MariaDB
-- (montat în /docker-entrypoint-initdb.d prin docker-compose.yml)
-- Tabela entității este "lockers"; a doua tabelă este "hubs" (hub-urile din
-- București), iar "users" se completează în Etapa 11.

-- Fără această linie, diacriticele se pot salva greșit
SET NAMES utf8mb4;

CREATE DATABASE IF NOT EXISTS lockerbox
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
USE lockerbox;

DROP TABLE IF EXISTS lockers;
DROP TABLE IF EXISTS hubs;
DROP TABLE IF EXISTS users;

CREATE TABLE users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nume VARCHAR(100) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  parola_hash VARCHAR(255) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE hubs (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nume VARCHAR(50) NOT NULL UNIQUE
);

CREATE TABLE lockers (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  hub_id INT UNSIGNED NULL,
  name VARCHAR(100) NOT NULL,
  rented BOOLEAN NOT NULL DEFAULT FALSE,
  size ENUM('small', 'medium', 'large') NOT NULL DEFAULT 'medium',
  zone VARCHAR(100) NOT NULL,
  slots_small SMALLINT UNSIGNED NOT NULL DEFAULT 3,
  slots_medium SMALLINT UNSIGNED NOT NULL DEFAULT 2,
  slots_large SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_lockers_user
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_lockers_hub
    FOREIGN KEY (hub_id) REFERENCES hubs (id) ON DELETE SET NULL,
  INDEX idx_lockers_user (user_id)
);

-- Date inițiale
INSERT INTO hubs (nume) VALUES ('Otopeni'), ('Militari'), ('Unirii');

-- Etapa 10: utilizator demo; autentificarea vine în Etapa 11 (parola nu este
-- folosită încă)
INSERT INTO users (id, nume, email, parola_hash)
VALUES (1, 'Utilizator Demo', 'demo@lockerbox.local', 'not-set-until-s11');

-- Cele cinci lockere din etapele anterioare; ultimele două nu au hub
-- (arată rolul lui LEFT JOIN)
INSERT INTO lockers
  (user_id, hub_id, name, rented, size, zone, slots_small, slots_medium, slots_large)
VALUES
  (1, 1, 'LOCKER B-101 (DEPOT OTOPENI)', FALSE, 'large',
   'DNCB Km 14 • Stație Colete Otopeni', 5, 2, 1),
  (1, 2, 'LOCKER B-204 (HUB MILITARI)', TRUE, 'medium',
   'Ieșire A1 • Militari Shopping Center', 0, 1, 3),
  (1, 3, 'LOCKER B-007 (PUNCT UNIRII)', FALSE, 'small',
   'Hub Central • Piața Unirii MP 0', 8, 4, 0),
  (1, NULL, 'LOCKER B-309 (STATION BĂNEASA)', FALSE, 'medium',
   'DN1 • Băneasa Shopping City', 3, 5, 2),
  (1, NULL, 'LOCKER B-512 (TERMINAL TITAN)', TRUE, 'large',
   'Bd. Theodor Pallady • Hub Titan', 2, 0, 1);
