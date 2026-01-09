<?php
header("Access-Control-Allow-Origin: *");
header("Content-Type: application/json; charset=UTF-8");

include_once '../src/Database.php';

$database = new Database();
$db = $database->getConnection();

$query = "
    SELECT 
        t.trip_id,
        r.route_number,
        r.departure_point,
        r.destination_point,
        t.departure_datetime,
        b.model as bus_model,
        b.seat_capacity
    FROM trips t
    JOIN routes r ON t.route_id = r.route_id
    JOIN buses b ON t.bus_id = b.bus_id
    WHERE t.is_deleted = false
    ORDER BY t.departure_datetime ASC
";

$stmt = $db->prepare($query);
$stmt->execute();
$trips = $stmt->fetchAll(PDO::FETCH_ASSOC);

foreach ($trips as &$trip) {
    if (!empty($trip['bus_image'])) {
        $data = stream_get_contents($trip['bus_image']);
        $trip['image_base64'] = base64_encode($data);
    } else {
        $trip['image_base64'] = null;
    }
    unset($trip['bus_image']);
}
unset($trip); 

echo json_encode($trips);