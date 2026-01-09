-- Роли
CREATE TABLE Roles (
    role_id SERIAL PRIMARY KEY,
    role_name VARCHAR(50) NOT NULL UNIQUE
);
INSERT INTO Roles (role_name) VALUES ('Администратор'), ('Диспетчер'), ('Кассир');

-- Авторизация (логин/пароль)
CREATE TABLE Authorizations (
    login VARCHAR(50) PRIMARY KEY,
    password_hash VARCHAR(255) NOT NULL
);

-- Сотрудники
CREATE TABLE Users (
    user_id SERIAL PRIMARY KEY,
    role_id INT REFERENCES Roles(role_id),
    login VARCHAR(50) REFERENCES Authorizations(login) ON DELETE CASCADE,
    last_name VARCHAR(50) NOT NULL,
    first_name VARCHAR(50) NOT NULL,
    middle_name VARCHAR(50)
);

-- Справочники
CREATE TABLE Buses (
    bus_id SERIAL PRIMARY KEY,
    license_plate VARCHAR(15) UNIQUE NOT NULL,
    model VARCHAR(100) NOT NULL,
    seat_capacity INT CHECK (seat_capacity > 0),
    bus_image BYTEA
);

CREATE TABLE Drivers (
    driver_id SERIAL PRIMARY KEY,
    last_name VARCHAR(50) NOT NULL,
    first_name VARCHAR(50) NOT NULL,
    middle_name VARCHAR(50)
);

CREATE TABLE Routes (
    route_id SERIAL PRIMARY KEY,
    route_number VARCHAR(20) NOT NULL,
    departure_point VARCHAR(100) NOT NULL,
    destination_point VARCHAR(100) NOT NULL,
    duration_minutes INT NOT NULL
);

-- Связь маршрутов и остановок (для цен)
CREATE TABLE Stops (
    stop_id SERIAL PRIMARY KEY,
    name VARCHAR(100) UNIQUE NOT NULL
);

CREATE TABLE Routes_Stops (
    route_id INT REFERENCES Routes(route_id) ON DELETE CASCADE,
    stop_id INT REFERENCES Stops(stop_id),
    stop_order INT NOT NULL,
    arrival_time_from_start INT NOT NULL,
    price_from_start DECIMAL(10,2) NOT NULL,
    PRIMARY KEY (route_id, stop_id)
);

-- Рейсы
CREATE TABLE Trips (
    trip_id SERIAL PRIMARY KEY,
    route_id INT REFERENCES Routes(route_id),
    bus_id INT REFERENCES Buses(bus_id),
    created_by_user_id INT REFERENCES Users(user_id),
    departure_datetime TIMESTAMP NOT NULL,
    arrival_datetime TIMESTAMP NOT NULL,
    is_deleted BOOLEAN DEFAULT FALSE
);

CREATE TABLE Trips_Drivers (
    trip_id INT REFERENCES Trips(trip_id) ON DELETE CASCADE,
    driver_id INT REFERENCES Drivers(driver_id),
    PRIMARY KEY (trip_id, driver_id)
);

-- Пассажиры и Билеты
CREATE TABLE Passengers (
    passenger_id SERIAL PRIMARY KEY,
    last_name VARCHAR(50) NOT NULL,
    first_name VARCHAR(50) NOT NULL,
    middle_name VARCHAR(50),
    passport_number VARCHAR(15) UNIQUE NOT NULL,
    birth_year INT NOT NULL
);

CREATE TABLE Tickets (
    ticket_id SERIAL PRIMARY KEY,
    trip_id INT REFERENCES Trips(trip_id),
    passenger_id INT REFERENCES Passengers(passenger_id),
    destination_stop_id INT REFERENCES Stops(stop_id),
    sold_by_user_id INT REFERENCES Users(user_id),
    seat_number INT NOT NULL,
    cost DECIMAL(10,2) NOT NULL,
    sale_date TIMESTAMP DEFAULT NOW(),
    UNIQUE(trip_id, seat_number) -- Защита от двойной продажи места
);

-- Добавляем Админа по умолчанию (пароль: admin)
-- Хэш для 'admin' (SHA256): 8c6976e5b5410415bde908bd4dee15dfb167a9c873fc4bb8a81f6f2ab448a918
INSERT INTO Authorizations VALUES ('admin', '8c6976e5b5410415bde908bd4dee15dfb167a9c873fc4bb8a81f6f2ab448a918');
INSERT INTO Users (role_id, login, last_name, first_name) VALUES (1, 'admin', 'Администратор', 'Главный');