<?php
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: POST");
header("Content-Type: application/json; charset=UTF-8");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit(0);
}

include_once '../src/Database.php';

$database = new Database();
$db = $database->getConnection();

$data = json_decode(file_get_contents("php://input"));

if (!empty($data->trip_id)) {
    try {
        $seat = rand(1, 15); 
        $cost = 500.00; 

        $query = "INSERT INTO tickets 
                 (trip_id, passenger_id, destination_stop_id, sold_by_user_id, seat_number, cost)
                 VALUES (:trip_id, 1, 3, 1, :seat, :cost)";
        

        $stmt = $db->prepare($query);
        
        $stmt->bindParam(":trip_id", $data->trip_id);
        $stmt->bindParam(":seat", $seat);
        $stmt->bindParam(":cost", $cost);

        if ($stmt->execute()) {
            echo json_encode(["message" => "Билет успешно куплен! Место: $seat"]);
        } else {
            echo json_encode(["message" => "Не удалось купить билет."]);
        }
    } catch (PDOException $e) {
        echo json_encode(["message" => "Ошибка БД: " . $e->getMessage()]);
    }
} else {
    echo json_encode(["message" => "Неполные данные."]);
}
?>