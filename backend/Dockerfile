FROM php:8.3-fpm

# Устанавливаем системные зависимости и драйвер pdo_pgsql
RUN apt-get update && apt-get install -y libpq-dev \
    && docker-php-ext-install pdo pdo_pgsql