<?php

header("Access-Control-Allow-Origin: *");
header('Content-Type: text/csv; charset=utf-8');
header('Content-Disposition: attachment; filename=tickets_report.csv');

include_once '../src/Database.php';
$database = new Database();
$db = $database->getConnection();

$output = fopen('php://output', 'w');

fputs($output, "\xEF\xBB\xBF");

fputcsv($output, ['ID Билета', 'Маршрут', 'Пассажир', 'Место', 'Цена', 'Дата продажи'], ";");

$query = "
    SELECT 
        t.ticket_id,
        r.route_number,
        p.last_name || ' ' || p.first_name as passenger_name,
        t.seat_number,
        t.cost,
        t.sale_date
    FROM tickets t
    JOIN trips tr ON t.trip_id = tr.trip_id
    JOIN routes r ON tr.route_id = r.route_id
    JOIN passengers p ON t.passenger_id = p.passenger_id
    ORDER BY t.sale_date DESC
";

$stmt = $db->prepare($query);
$stmt->execute();

while ($row = $stmt->fetch(PDO::FETCH_ASSOC)) {
    fputcsv($output, $row, ";");
}

fclose($output);
?>