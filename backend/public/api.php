<?php
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Headers: Content-Type");
header("Access-Control-Allow-Methods: GET, POST, DELETE, OPTIONS");
header("Content-Type: application/json; charset=UTF-8");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') exit(0);

$dsn = "pgsql:host=db;port=5432;dbname=passenger_transport;user=postgres;password=1234;options='--client_encoding=UTF8'";

try {
    $options = [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION
    ];
    
    $pdo = new PDO($dsn, null, null, $options); // Логин/пароль уже в DSN
} catch (PDOException $e) {
    echo json_encode(['status' => 'error', 'message' => 'DB Error: ' . $e->getMessage()]);
    exit;
}

$input = json_decode(file_get_contents("php://input"), true);
$action = $_GET['action'] ?? '';

// === ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ ===
function validateFIO($text) {
    return preg_match('/^[а-яА-ЯёЁa-zA-Z]+(?:-[а-яА-ЯёЁa-zA-Z]+)?(?:\s+[а-яА-ЯёЁa-zA-Z]+(?:-[а-яА-ЯёЁa-zA-Z]+)?)*$/u', $text);
}
function validatePassport($text) {
    return preg_match('/^\d{10}$/', $text);
}
function validateNamePart($text) {
    return preg_match('/^[а-яА-ЯёЁa-zA-Z]+(?:-[а-яА-ЯёЁa-zA-Z]+)*$/u', $text);
}

// === ОБЩИЕ СПРАВОЧНИКИ ===
if ($action === 'get_all_stops_list') {
    // Получаем список уникальных названий городов для подсказок
    $stmt = $pdo->query("SELECT DISTINCT name FROM stops ORDER BY name");
    echo json_encode($stmt->fetchAll(PDO::FETCH_COLUMN));
    exit;
}

// === АВТОРИЗАЦИЯ ===
if ($action === 'login') {
    $hash = hash('sha256', $input['password'] ?? '');
    $stmt = $pdo->prepare("SELECT u.*, r.role_name FROM users u JOIN roles r ON u.role_id = r.role_id JOIN authorizations a ON u.login = a.login WHERE u.login = ? AND a.password_hash = ?");
    $stmt->execute([$input['login'], $hash]);
    if ($user = $stmt->fetch(PDO::FETCH_ASSOC)) echo json_encode(['status' => 'success', 'user' => $user]);
    else echo json_encode(['status' => 'error', 'message' => 'Неверный логин/пароль']);
    exit;
}

/* ================== АВТОБУСЫ (С картинками и моделями) ================== */
if ($action === 'get_buses') {
    $stmt = $pdo->query("SELECT bus_id, license_plate, model, seat_capacity, encode(bus_image, 'base64') as image FROM buses ORDER BY bus_id");
    echo json_encode($stmt->fetchAll(PDO::FETCH_ASSOC));
    exit;
}

// НОВОЕ: Получение списка моделей для подсказок
if ($action === 'get_bus_models') {
    $stmt = $pdo->query("SELECT DISTINCT model FROM buses ORDER BY model");
    echo json_encode($stmt->fetchAll(PDO::FETCH_COLUMN));
    exit;
}

if ($action === 'save_bus') {
    try {
        $imgParam = null;
        $shouldUpdateImage = false;

        if (isset($input['image'])) {
            if ($input['image'] === 'REMOVE') {
                $imgParam = null; 
                $shouldUpdateImage = true;
            } elseif (!empty($input['image'])) {
                $base64 = explode(',', $input['image'])[1] ?? $input['image'];
                $imgParam = '\x' . bin2hex(base64_decode($base64));
                $shouldUpdateImage = true;
            }
        }

        if (empty($input['bus_id'])) {
            $stmt = $pdo->prepare("INSERT INTO buses (license_plate, model, seat_capacity, bus_image) VALUES (?, ?, ?, ?)");
            $stmt->execute([$input['license'], $input['model'], $input['seats'], $imgParam]);
        } else {
            $sql = "UPDATE buses SET license_plate=?, model=?, seat_capacity=?";
            $params = [$input['license'], $input['model'], $input['seats']];
            
            if ($shouldUpdateImage) {
                $sql .= ", bus_image=?";
                $params[] = $imgParam;
            }
            
            $sql .= " WHERE bus_id=?";
            $params[] = $input['bus_id'];
            
            $pdo->prepare($sql)->execute($params);
        }
        echo json_encode(['status' => 'success']);

    } catch (PDOException $e) {
        if ($e->getCode() == '23505') {
            echo json_encode(['status' => 'error', 'message' => 'Автобус с таким гос. номером уже существует!']);
        } else {
            echo json_encode(['status' => 'error', 'message' => 'Ошибка БД: ' . $e->getMessage()]);
        }
    } catch (Exception $e) {
        echo json_encode(['status' => 'error', 'message' => $e->getMessage()]);
    }
    exit;
}

if ($action === 'delete_bus') {
    $check = $pdo->prepare("SELECT COUNT(*) FROM trips WHERE bus_id = ?");
    $check->execute([$input['id']]);
    if ($check->fetchColumn() > 0) {
        echo json_encode(['status' => 'error', 'message' => 'Нельзя удалить автобус, который назначен на рейсы (даже архивные).']);
    } else {
        $pdo->prepare("DELETE FROM buses WHERE bus_id = ?")->execute([$input['id']]);
        echo json_encode(['status' => 'success']);
    }
    exit;
}

// === ВОДИТЕЛИ ===
if ($action === 'get_drivers') {
    echo json_encode($pdo->query("SELECT * FROM drivers ORDER BY last_name")->fetchAll(PDO::FETCH_ASSOC));
    exit;
}
// === 2. ОБНОВЛЕННЫЙ БЛОК СОХРАНЕНИЯ ВОДИТЕЛЯ ===
if ($action === 'save_driver') {
    $ln = trim($input['last_name']);
    $fn = trim($input['first_name']);
    $mn = trim($input['middle_name']);

    // Проверяем каждое поле отдельно
    if (!validateNamePart($ln)) {
        echo json_encode(['status' => 'error', 'message' => 'Фамилия некорректна! Только буквы и одиночные дефисы внутри.']); exit;
    }
    if (!validateNamePart($fn)) {
        echo json_encode(['status' => 'error', 'message' => 'Имя некорректно!']); exit;
    }
    if (!empty($mn) && !validateNamePart($mn)) {
        echo json_encode(['status' => 'error', 'message' => 'Отчество некорректно!']); exit;
    }

    if (empty($input['driver_id'])) {
        $pdo->prepare("INSERT INTO drivers (last_name, first_name, middle_name) VALUES (?, ?, ?)")
            ->execute([$ln, $fn, $mn]);
    } else {
        $pdo->prepare("UPDATE drivers SET last_name=?, first_name=?, middle_name=? WHERE driver_id=?")
            ->execute([$ln, $fn, $mn, $input['driver_id']]);
    }
    echo json_encode(['status' => 'success']);
    exit;
}
if ($action === 'delete_driver') {
    $pdo->prepare("DELETE FROM drivers WHERE driver_id = ?")->execute([$input['id']]);
    echo json_encode(['status' => 'success']);
    exit;
}

// === МАРШРУТЫ ===
if ($action === 'get_routes') {
    $sql = "
        SELECT r.*, 
        (SELECT MAX(price_from_start) FROM routes_stops rs WHERE rs.route_id = r.route_id) as total_price
        FROM routes r 
        ORDER BY r.route_number
    ";
    echo json_encode($pdo->query($sql)->fetchAll(PDO::FETCH_ASSOC));
    exit;
}
if ($action === 'get_route_details') {
    $id = $_GET['id'];
    $route = $pdo->prepare("SELECT * FROM routes WHERE route_id = ?");
    $route->execute([$id]);
    $rData = $route->fetch(PDO::FETCH_ASSOC);
    
    $stops = $pdo->prepare("SELECT rs.*, s.name FROM routes_stops rs JOIN stops s ON rs.stop_id = s.stop_id WHERE rs.route_id = ? ORDER BY rs.stop_order");
    $stops->execute([$id]);
    $rData['stops'] = $stops->fetchAll(PDO::FETCH_ASSOC);
    
    echo json_encode($rData);
    exit;
}
if ($action === 'save_route') {
    try {
        $pdo->beginTransaction();
        $routeId = $input['route_id'] ?? null;
        
        // 1. Сохраняем "шапку" маршрута
        if (!$routeId) {
            $stmt = $pdo->prepare("INSERT INTO routes (route_number, departure_point, destination_point, duration_minutes) VALUES (?, ?, ?, ?) RETURNING route_id");
            $stmt->execute([$input['number'], $input['dep'], $input['dest'], $input['duration']]);
            $routeId = $stmt->fetchColumn();
        } else {
            $pdo->prepare("UPDATE routes SET route_number=?, departure_point=?, destination_point=?, duration_minutes=? WHERE route_id=?")
                ->execute([$input['number'], $input['dep'], $input['dest'], $input['duration'], $routeId]);
            // Удаляем старые остановки перед перезаписью
            $pdo->prepare("DELETE FROM routes_stops WHERE route_id = ?")->execute([$routeId]);
        }

        // Вспомогательная функция для получения ID остановки по имени
        $getStopId = function($name) use ($pdo) {
            $sCheck = $pdo->prepare("SELECT stop_id FROM stops WHERE name = ?");
            $sCheck->execute([$name]);
            if ($row = $sCheck->fetch()) return $row['stop_id'];
            
            $sIns = $pdo->prepare("INSERT INTO stops (name) VALUES (?) RETURNING stop_id");
            $sIns->execute([$name]);
            return $sIns->fetchColumn();
        };

        // 2. Сохраняем ПРОМЕЖУТОЧНЫЕ остановки
        $orderCounter = 1;
        foreach ($input['stops'] as $stop) {
            $stopId = $getStopId($stop['name']);
            
            $pdo->prepare("INSERT INTO routes_stops (route_id, stop_id, stop_order, arrival_time_from_start, price_from_start) VALUES (?, ?, ?, ?, ?)")
                ->execute([$routeId, $stopId, $orderCounter++, $stop['time'], $stop['price']]);
        }

        // 3. АВТОМАТИЧЕСКИ добавляем КОНЕЧНУЮ остановку ("Куда")
        // Чтобы можно было купить билет до конца
        $destStopId = $getStopId($input['dest']);
        $pdo->prepare("INSERT INTO routes_stops (route_id, stop_id, stop_order, arrival_time_from_start, price_from_start) VALUES (?, ?, ?, ?, ?)")
            ->execute([$routeId, $destStopId, $orderCounter, $input['duration'], $input['total_price']]);

        $pdo->commit();
        echo json_encode(['status' => 'success']);
    } catch (Exception $e) { 
        $pdo->rollBack(); 
        echo json_encode(['status' => 'error', 'message' => $e->getMessage()]); 
    }
    exit;
}
if ($action === 'delete_route') {
    // Каскадное удаление настроено в БД, но для безопасности проверим рейсы
    $check = $pdo->prepare("SELECT COUNT(*) FROM trips WHERE route_id = ? AND is_deleted = FALSE");
    $check->execute([$input['id']]);
    if ($check->fetchColumn() > 0) {
        echo json_encode(['status' => 'error', 'message' => 'Нельзя удалить маршрут, по которому есть активные рейсы!']);
    } else {
        $pdo->prepare("DELETE FROM routes WHERE route_id = ?")->execute([$input['id']]);
        echo json_encode(['status' => 'success']);
    }
    exit;
}

// === РЕЙСЫ ===
if ($action === 'get_trips') {
    $sql = "
        SELECT 
            t.trip_id, 
            r.route_number, 
            r.departure_point, 
            r.destination_point, 
            t.departure_datetime, 
            t.arrival_datetime, 
            b.model, 
            b.seat_capacity, 
            (b.seat_capacity - (SELECT COUNT(*) FROM tickets WHERE trip_id = t.trip_id)) as free_seats, 
            t.is_deleted
        FROM trips t
        JOIN routes r ON t.route_id = r.route_id
        JOIN buses b ON t.bus_id = b.bus_id
        WHERE t.is_deleted = FALSE
    ";
    
    $params = [];
    
    if (!empty($_GET['from'])) { 
        $sql .= " AND LOWER(r.departure_point) LIKE ?"; 
        $params[] = "%" . strtolower($_GET['from']) . "%"; 
    }
    
    if (!empty($_GET['to'])) { 
        $sql .= " AND LOWER(r.destination_point) LIKE ?"; 
        $params[] = "%" . strtolower($_GET['to']) . "%"; 
    }
    
    if (!empty($_GET['date'])) { 
        $sql .= " AND DATE(t.departure_datetime) = ?"; 
        $params[] = $_GET['date']; 
    } else {
        $sql .= " AND t.departure_datetime >= NOW()";
    }
    
    $sql .= " ORDER BY t.departure_datetime ASC";
    
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    echo json_encode($stmt->fetchAll(PDO::FETCH_ASSOC));
    exit;
}
if ($action === 'get_all_trips_admin') {
    // Админ видит всё, даже удаленные
    $sql = "SELECT t.trip_id, r.route_id, r.route_number, r.departure_point, r.destination_point, t.departure_datetime, t.arrival_datetime, t.bus_id, b.model, b.seat_capacity, t.is_deleted, (SELECT string_agg(d.last_name, ', ') FROM trips_drivers td JOIN drivers d ON td.driver_id = d.driver_id WHERE td.trip_id = t.trip_id) as driver_names FROM trips t JOIN routes r ON t.route_id = r.route_id JOIN buses b ON t.bus_id = b.bus_id ORDER BY t.departure_datetime DESC";
    echo json_encode($pdo->query($sql)->fetchAll(PDO::FETCH_ASSOC));
    exit;
}
if ($action === 'get_trip_details') {
    // Получаем детали для редактирования
    $id = $_GET['id'];
    $trip = $pdo->prepare("SELECT * FROM trips WHERE trip_id = ?");
    $trip->execute([$id]);
    $tData = $trip->fetch(PDO::FETCH_ASSOC);
    
    // Получаем ID водителей
    $drvs = $pdo->prepare("SELECT driver_id FROM trips_drivers WHERE trip_id = ?");
    $drvs->execute([$id]);
    $tData['driver_ids'] = $drvs->fetchAll(PDO::FETCH_COLUMN);
    
    echo json_encode($tData);
    exit;
}
if ($action === 'save_trip') {
    try {
        $pdo->beginTransaction();
        
        // === ВАЛИДАЦИЯ ВРЕМЕНИ НА СЕРВЕРЕ ===
        $startTs = strtotime($input['start']);
        $endTs = strtotime($input['end']);
        $now = time();

        if ($endTs <= $startTs) {
            throw new Exception("Время прибытия должно быть позже времени отправления!");
        }

        // Проверка на прошлое (только для новых рейсов)
        $tripId = $input['trip_id'] ?? null;
        if (!$tripId && $startTs < $now) {
            throw new Exception("Нельзя создать рейс в прошлом!");
        }
        
        if (!$tripId) {
            $stmt = $pdo->prepare("INSERT INTO trips (route_id, bus_id, created_by_user_id, departure_datetime, arrival_datetime) VALUES (?, ?, ?, ?, ?) RETURNING trip_id");
            $stmt->execute([$input['route_id'], $input['bus_id'], $input['user_id'], $input['start'], $input['end']]);
            $tripId = $stmt->fetchColumn();
        } else {
            $pdo->prepare("UPDATE trips SET route_id=?, bus_id=?, departure_datetime=?, arrival_datetime=? WHERE trip_id=?")
                ->execute([$input['route_id'], $input['bus_id'], $input['start'], $input['end'], $tripId]);
        }
        
        $pdo->prepare("DELETE FROM trips_drivers WHERE trip_id = ?")->execute([$tripId]);
        foreach ($input['driver_ids'] as $dId) {
            $pdo->prepare("INSERT INTO trips_drivers (trip_id, driver_id) VALUES (?, ?)")->execute([$tripId, $dId]);
        }

        $pdo->commit();
        echo json_encode(['status' => 'success']);
    } catch (Exception $e) { 
        $pdo->rollBack(); 
        echo json_encode(['status' => 'error', 'message' => $e->getMessage()]); 
    }
    exit;
}
if ($action === 'delete_trip') {
    $pdo->prepare("UPDATE trips SET is_deleted = NOT is_deleted WHERE trip_id = ?")->execute([$input['id']]);
    echo json_encode(['status' => 'success']);
    exit;
}
if ($action === 'get_available_resources') {
    // Та же логика проверки конфликтов
    $start = $input['start'];
    $end = $input['end'];
    $excl = $input['trip_id'] ?? 0;
    
    $stmtBus = $pdo->prepare("SELECT * FROM buses WHERE bus_id NOT IN (SELECT bus_id FROM trips WHERE is_deleted=FALSE AND trip_id != ? AND (departure_datetime < ? AND arrival_datetime > ?))");
    $stmtBus->execute([$excl, $end, $start]);
    
    $stmtDrv = $pdo->prepare("SELECT * FROM drivers WHERE driver_id NOT IN (SELECT td.driver_id FROM trips_drivers td JOIN trips t ON td.trip_id = t.trip_id WHERE t.is_deleted=FALSE AND t.trip_id != ? AND (t.departure_datetime < ? AND t.arrival_datetime > ?))");
    $stmtDrv->execute([$excl, $end, $start]);
    
    echo json_encode(['buses' => $stmtBus->fetchAll(PDO::FETCH_ASSOC), 'drivers' => $stmtDrv->fetchAll(PDO::FETCH_ASSOC)]);
    exit;
}

// === ПРОДАЖА И ОСТАНОВКИ ===
if ($action === 'get_trip_stops') {
    $stmt = $pdo->prepare("SELECT rs.stop_id, s.name, rs.price_from_start FROM trips t JOIN routes_stops rs ON t.route_id = rs.route_id JOIN stops s ON rs.stop_id = s.stop_id WHERE t.trip_id = ? ORDER BY rs.stop_order");
    $stmt->execute([$_GET['trip_id']]);
    echo json_encode($stmt->fetchAll(PDO::FETCH_ASSOC));
    exit;
}
// === ПРОДАЖА БИЛЕТОВ (С ПРОВЕРКАМИ ДУБЛЕЙ) ===
if ($action === 'sell_ticket') {
    // 1. Валидация формата
    if (!validatePassport($input['passport'])) {
        echo json_encode(['status' => 'error', 'message' => 'Некорректный паспорт (только цифры)!']); exit;
    }
    if (!validateFIO($input['fio'])) {
        echo json_encode(['status' => 'error', 'message' => 'Некорректное ФИО!']); exit;
    }

    try {
        $pdo->beginTransaction();

        // 2. Поиск или Создание пассажира
        $passId = null;
        $checkP = $pdo->prepare("SELECT passenger_id FROM passengers WHERE passport_number = ?");
        $checkP->execute([$input['passport']]);
        
        if ($res = $checkP->fetch()) {
            $passId = $res['passenger_id'];
        } else {
            $fio = explode(" ", $input['fio']);
            $insP = $pdo->prepare("INSERT INTO passengers (last_name, first_name, middle_name, passport_number, birth_year) VALUES (?, ?, ?, ?, ?) RETURNING passenger_id");
            $insP->execute([$fio[0] ?? '-', $fio[1] ?? '-', $fio[2] ?? '', $input['passport'], 1990]);
            $passId = $insP->fetchColumn();
        }

        // 3. ПРОВЕРКА: Не купил ли этот пассажир уже билет на этот рейс?
        $checkDoubleTicket = $pdo->prepare("SELECT COUNT(*) FROM tickets WHERE trip_id = ? AND passenger_id = ?");
        $checkDoubleTicket->execute([$input['trip_id'], $passId]);
        if ($checkDoubleTicket->fetchColumn() > 0) {
            throw new Exception("Этот пассажир (паспорт {$input['passport']}) уже купил билет на данный рейс!");
        }

        // 4. ПРОВЕРКА: Не занято ли место?
        $checkSeat = $pdo->prepare("SELECT COUNT(*) FROM tickets WHERE trip_id = ? AND seat_number = ?");
        $checkSeat->execute([$input['trip_id'], $input['seat']]);
        if ($checkSeat->fetchColumn() > 0) {
            throw new Exception("Место №{$input['seat']} уже занято! Пожалуйста, выберите другое.");
        }

        // 5. Проверка цены (чтобы не подменили)
        $checkPrice = $pdo->prepare("SELECT rs.price_from_start FROM trips t JOIN routes_stops rs ON t.route_id = rs.route_id WHERE t.trip_id = ? AND rs.stop_id = ?");
        $checkPrice->execute([$input['trip_id'], $input['stop_id']]);
        $realPrice = $checkPrice->fetchColumn();
        
        if ($realPrice === false) throw new Exception("Ошибка цены");

        // 6. Продажа
        $sellerId = $input['user_id'] ?? 1;

        $stmt = $pdo->prepare("INSERT INTO tickets (trip_id, passenger_id, destination_stop_id, sold_by_user_id, seat_number, cost) VALUES (?, ?, ?, ?, ?, ?)");
        $stmt->execute([$input['trip_id'], $passId, $input['stop_id'], $sellerId, $input['seat'], $realPrice]);
        
        $pdo->commit();
        echo json_encode(['status' => 'success']);
    } catch (Exception $e) {
        $pdo->rollBack();
        echo json_encode(['status' => 'error', 'message' => $e->getMessage()]);
    }
    exit;
}
if ($action === 'hard_delete_trip') {
    try {
        $pdo->beginTransaction();
        $id = $input['id'];

        $pdo->prepare("DELETE FROM tickets WHERE trip_id = ?")->execute([$id]);

        $pdo->prepare("DELETE FROM trips_drivers WHERE trip_id = ?")->execute([$id]);

        $pdo->prepare("DELETE FROM trips WHERE trip_id = ?")->execute([$id]);

        $pdo->commit();
        echo json_encode(['status' => 'success']);
    } catch (Exception $e) {
        $pdo->rollBack();
        echo json_encode(['status' => 'error', 'message' => $e->getMessage()]);
    }
    exit;
}

// === УПРАВЛЕНИЕ МЕСТАМИ И БИЛЕТАМИ ===

// 1. Получить занятые места для рейса
if ($action === 'get_trip_seats') {
    $tripId = $_GET['trip_id'];
    
    // Вместимость автобуса
    $stmtCap = $pdo->prepare("SELECT b.seat_capacity FROM trips t JOIN buses b ON t.bus_id = b.bus_id WHERE t.trip_id = ?");
    $stmtCap->execute([$tripId]);
    $capacity = $stmtCap->fetchColumn();

    // Занятые места
    $stmtOcc = $pdo->prepare("SELECT seat_number FROM tickets WHERE trip_id = ?");
    $stmtOcc->execute([$tripId]);
    $occupied = $stmtOcc->fetchAll(PDO::FETCH_COLUMN);

    echo json_encode([
        'capacity' => $capacity,
        'occupied' => $occupied
    ]);
    exit;
}

// 2. Получить список всех билетов на рейс (Ведомость)
if ($action === 'get_trip_tickets') {
    $tripId = $_GET['trip_id'];
    $sql = "
        SELECT 
            t.ticket_id, 
            t.seat_number, 
            t.cost,
            p.passenger_id,
            p.last_name, 
            p.first_name, 
            p.middle_name, 
            p.passport_number,
            s.name as destination
        FROM tickets t
        JOIN passengers p ON t.passenger_id = p.passenger_id
        JOIN stops s ON t.destination_stop_id = s.stop_id
        WHERE t.trip_id = ?
        ORDER BY t.seat_number ASC
    ";
    $stmt = $pdo->prepare($sql);
    $stmt->execute([$tripId]);
    echo json_encode($stmt->fetchAll(PDO::FETCH_ASSOC));
    exit;
}

// 3. Редактирование пассажира (в уже проданном билете)
if ($action === 'update_ticket_passenger') {
    // Валидация на сервере
    if (!validatePassport($input['passport'])) {
        echo json_encode(['status' => 'error', 'message' => 'Некорректный паспорт']); exit;
    }
    // ФИО
    if (!validateFIO($input['last_name']) || !validateFIO($input['first_name'])) {
        echo json_encode(['status' => 'error', 'message' => 'Некорректное ФИО']); exit;
    }

    try {
        $pdo->prepare("UPDATE passengers SET last_name=?, first_name=?, middle_name=?, passport_number=? WHERE passenger_id=?")
            ->execute([
                $input['last_name'], 
                $input['first_name'], 
                $input['middle_name'], 
                $input['passport'], 
                $input['passenger_id']
            ]);
        echo json_encode(['status' => 'success']);
    } catch (Exception $e) {
        echo json_encode(['status' => 'error', 'message' => $e->getMessage()]);
    }
    exit;
}

// 4. Удаление (возврат) билета
if ($action === 'refund_ticket') {
    $pdo->prepare("DELETE FROM tickets WHERE ticket_id = ?")->execute([$input['ticket_id']]);
    echo json_encode(['status' => 'success']);
    exit;
}
// === УПРАВЛЕНИЕ ПОЛЬЗОВАТЕЛЯМИ (СОТРУДНИКАМИ) ===

if ($action === 'get_roles') {
    echo json_encode($pdo->query("SELECT * FROM roles ORDER BY role_name")->fetchAll(PDO::FETCH_ASSOC));
    exit;
}

if ($action === 'get_users') {
    $sql = "
        SELECT u.user_id, u.login, u.last_name, u.first_name, u.middle_name, u.role_id, r.role_name
        FROM users u
        JOIN roles r ON u.role_id = r.role_id
        ORDER BY u.last_name
    ";
    echo json_encode($pdo->query($sql)->fetchAll(PDO::FETCH_ASSOC));
    exit;
}

if ($action === 'save_user') {
    // Валидация ФИО
    if (!validateFIO($input['last_name']) || !validateFIO($input['first_name'])) {
        echo json_encode(['status' => 'error', 'message' => 'Некорректное ФИО']); exit;
    }

    try {
        $pdo->beginTransaction();

        // 1. СОЗДАНИЕ НОВОГО
        if (empty($input['user_id'])) {
            if (empty($input['password'])) throw new Exception("Для нового сотрудника нужен пароль!");
            
            // Сначала создаем логин/пароль в authorizations
            $hash = hash('sha256', $input['password']);
            $stmtAuth = $pdo->prepare("INSERT INTO authorizations (login, password_hash) VALUES (?, ?)");
            $stmtAuth->execute([$input['login'], $hash]);

            // Затем профиль в users
            $stmtUser = $pdo->prepare("INSERT INTO users (role_id, login, last_name, first_name, middle_name) VALUES (?, ?, ?, ?, ?)");
            $stmtUser->execute([$input['role_id'], $input['login'], $input['last_name'], $input['first_name'], $input['middle_name']]);
        } 
        // 2. РЕДАКТИРОВАНИЕ СУЩЕСТВУЮЩЕГО
        else {
            // Обновляем данные профиля
            $stmtUpd = $pdo->prepare("UPDATE users SET last_name=?, first_name=?, middle_name=?, role_id=? WHERE user_id=?");
            $stmtUpd->execute([$input['last_name'], $input['first_name'], $input['middle_name'], $input['role_id'], $input['user_id']]);

            // Если введен пароль — обновляем его (иначе оставляем старый)
            if (!empty($input['password'])) {
                $hash = hash('sha256', $input['password']);
                // Логин менять нельзя (он PK), поэтому ищем по старому логину из user_id
                // (Для упрощения считаем, что логин не меняется при редактировании)
                $login = $input['login']; 
                $pdo->prepare("UPDATE authorizations SET password_hash=? WHERE login=?")->execute([$hash, $login]);
            }
        }

        $pdo->commit();
        echo json_encode(['status' => 'success']);

    } catch (PDOException $e) {
        $pdo->rollBack();
        if ($e->getCode() == '23505') {
            echo json_encode(['status' => 'error', 'message' => 'Такой логин уже занят!']);
        } else {
            echo json_encode(['status' => 'error', 'message' => 'Ошибка БД: ' . $e->getMessage()]);
        }
    } catch (Exception $e) {
        $pdo->rollBack();
        echo json_encode(['status' => 'error', 'message' => $e->getMessage()]);
    }
    exit;
}

if ($action === 'delete_user') {
    try {
        // Удаляем из authorizations. Благодаря ON DELETE CASCADE в БД, 
        // запись из users удалится автоматически.
        $login = $input['login'];
        
        // Защита: нельзя удалить самого себя (админа под которым сидишь)
        // Но для простоты опустим, просто выполняем удаление
        if ($login === 'admin') throw new Exception("Главного администратора удалять нельзя!");

        $pdo->prepare("DELETE FROM authorizations WHERE login = ?")->execute([$login]);
        echo json_encode(['status' => 'success']);
    } catch (Exception $e) {
        echo json_encode(['status' => 'error', 'message' => $e->getMessage()]);
    }
    exit;
}
?>