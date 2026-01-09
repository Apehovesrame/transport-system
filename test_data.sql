-- === ПОЛНЫЙ СКРИПТ ЗАПОЛНЕНИЯ ТЕСТОВЫМИ ДАННЫМИ (v2) ===

-- 1. Полная очистка всех таблиц и сброс счетчиков ID
-- TRUNCATE... RESTART IDENTITY CASCADE - это мощная команда, которая
-- очищает все указанные таблицы и связанные с ними данные, а затем
-- сбрасывает автоинкремент (SERIAL) обратно на 1.
TRUNCATE TABLE
    roles, authorizations, users,
    buses, drivers, routes, stops,
    routes_stops, trips, trips_drivers,
    passengers, tickets
RESTART IDENTITY CASCADE;

-- 2. Заполнение базовых данных: Роли и Администратор
-- (логин: admin, пароль: admin)
INSERT INTO roles (role_name) VALUES ('Администратор'), ('Диспетчер'), ('Кассир');
INSERT INTO authorizations (login, password_hash) VALUES ('admin', '8c6976e5b5410415bde908bd4dee15dfb167a9c873fc4bb8a81f6f2ab448a918');
INSERT INTO users (role_id, login, last_name, first_name) VALUES (1, 'admin', 'Главный', 'Администратор');
-- Добавим Кассира для тестов (логин: kassir, пароль: 123)
INSERT INTO authorizations (login, password_hash) VALUES ('kassir', '6ca13d52ca70c883e0f0bb101e425a89e8624de51db2d2392593af6a84118090');
INSERT INTO users (role_id, login, last_name, first_name) VALUES (3, 'kassir', 'Петрова', 'Анна');


-- 3. Заполнение справочников
-- Водители
INSERT INTO drivers (last_name, first_name, middle_name) VALUES
('Иванов', 'Сергей', 'Петрович'),
('Смирнов', 'Андрей', 'Николаевич'),
('Кузнецов', 'Дмитрий', 'Алексеевич'),
('Попов', 'Максим', 'Владимирович'),
('Волков', 'Олег', 'Михайлович');

-- Автобусы
INSERT INTO buses (license_plate, model, seat_capacity) VALUES
('А111АА33', 'Mercedes Sprinter', 19),
('В222ВВ33', 'ПАЗ Vector NEXT', 25),
('С333СС77', 'Higer KLQ 6826', 35),
('Е444КХ77', 'MAN Lion''s Coach', 51),
('К555ММ33', 'ГАЗель Next', 16);

-- Остановки (Города)
INSERT INTO stops (name) VALUES
('Муром'), ('Москва'), ('Владимир'), ('Нижний Новгород'), ('Казань'),
('Рязань'), ('Покров'), ('Гороховец'), ('Касимов'), ('Арзамас');

-- 4. Создаем МАРШРУТЫ
INSERT INTO routes (route_number, departure_point, destination_point, duration_minutes) VALUES
('505', 'Муром', 'Москва', 300),          -- 5 часов
('202', 'Муром', 'Нижний Новгород', 180), -- 3 часа
('777', 'Муром', 'Казань', 480),          -- 8 часов
('111', 'Муром', 'Владимир', 120);        -- 2 часа

-- 5. Заполняем ПРОМЕЖУТОЧНЫЕ ОСТАНОВКИ и ЦЕНЫ
-- Маршрут №505 (Муром -> Москва)
INSERT INTO routes_stops (route_id, stop_id, stop_order, arrival_time_from_start, price_from_start) VALUES
(1, (SELECT stop_id FROM stops WHERE name='Муром'),    1, 0, 0),
(1, (SELECT stop_id FROM stops WHERE name='Владимир'), 2, 120, 500),
(1, (SELECT stop_id FROM stops WHERE name='Покров'),   3, 180, 850),
(1, (SELECT stop_id FROM stops WHERE name='Москва'),   4, 300, 1500);

-- Маршрут №202 (Муром -> Нижний Новгород)
INSERT INTO routes_stops (route_id, stop_id, stop_order, arrival_time_from_start, price_from_start) VALUES
(2, (SELECT stop_id FROM stops WHERE name='Муром'),    1, 0, 0),
(2, (SELECT stop_id FROM stops WHERE name='Гороховец'),2, 90, 400),
(2, (SELECT stop_id FROM stops WHERE name='Нижний Новгород'), 3, 180, 900);

-- Маршрут №777 (Муром -> Казань)
INSERT INTO routes_stops (route_id, stop_id, stop_order, arrival_time_from_start, price_from_start) VALUES
(3, (SELECT stop_id FROM stops WHERE name='Муром'),    1, 0, 0),
(3, (SELECT stop_id FROM stops WHERE name='Арзамас'),  2, 180, 1200),
(3, (SELECT stop_id FROM stops WHERE name='Казань'),   3, 480, 2500);

-- Маршрут №111 (Муром -> Владимир, без промежуточных)
INSERT INTO routes_stops (route_id, stop_id, stop_order, arrival_time_from_start, price_from_start) VALUES
(4, (SELECT stop_id FROM stops WHERE name='Муром'),    1, 0, 0),
(4, (SELECT stop_id FROM stops WHERE name='Владимир'), 2, 120, 550);

-- 6. Создаем РЕЙСЫ (расписание на ближайшие дни)
-- NOW() - текущее время. Даты будут всегда актуальны.
-- Рейсы на сегодня (если еще не поздно)
INSERT INTO trips (route_id, bus_id, created_by_user_id, departure_datetime, arrival_datetime) VALUES
(2, 3, 1, (NOW()::date)::timestamp + INTERVAL '18 hours', (NOW()::date)::timestamp + INTERVAL '21 hours'); -- Муром-НН сегодня в 18:00

-- Рейсы на завтра
INSERT INTO trips (route_id, bus_id, created_by_user_id, departure_datetime, arrival_datetime) VALUES
(1, 4, 1, (NOW()::date + 1)::timestamp + INTERVAL '8 hours', (NOW()::date + 1)::timestamp + INTERVAL '13 hours'), -- Муром-Москва завтра в 8 утра
(4, 1, 1, (NOW()::date + 1)::timestamp + INTERVAL '15 hours', (NOW()::date + 1)::timestamp + INTERVAL '17 hours'); -- Муром-Владимир завтра в 15:00

-- Рейс на послезавтра
INSERT INTO trips (route_id, bus_id, created_by_user_id, departure_datetime, arrival_datetime) VALUES
(3, 4, 1, (NOW()::date + 2)::timestamp + INTERVAL '22 hours', (NOW()::date + 3)::timestamp + INTERVAL '6 hours'); -- Муром-Казань послезавтра вечером

-- 7. Назначаем ВОДИТЕЛЕЙ на рейсы
INSERT INTO trips_drivers (trip_id, driver_id) VALUES
(1, 1),             -- Рейс 1 (ID=1) - 1 водитель
(2, 2), (2, 3),     -- Рейс 2 (ID=2) - 2 водителя (дальний)
(3, 4),             -- Рейс 3 (ID=3) - 1 водитель
(4, 1), (4, 5);     -- Рейс 4 (ID=4) - 2 водителя

-- 8. Продадим пару билетов для демонстрации
-- Создаем пассажира
INSERT INTO passengers (last_name, first_name, passport_number, birth_year) VALUES ('Тестов', 'Павел', '1234567890', 1995);
-- Продаем ему билет на завтрашний рейс в Москву
INSERT INTO tickets (trip_id, passenger_id, destination_stop_id, sold_by_user_id, seat_number, cost) VALUES
(2, 1, (SELECT stop_id FROM stops WHERE name='Москва'), 1, 5, 1500);