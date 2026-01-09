<?php
class Database {
    private $host = 'db';
    private $db_name = 'passenger_transport';
    private $username = 'postgres';
    private $password = '1234';
    public $conn;

    // Метод для получения соединения с БД
    public function getConnection() {
        $this->conn = null;
        try {
            // Подключаемся к PostgreSQL через драйвер PDO
            $this->conn = new PDO(
                "pgsql:host=" . $this->host . ";dbname=" . $this->db_name,
                $this->username,
                $this->password
            );
            $this->conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        } catch(PDOException $exception) {
            echo "Ошибка подключения: " . $exception->getMessage();
        }
        return $this->conn;
    }
}