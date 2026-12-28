<?php
function siteverify(string $secret, string $token): ?array
{
    $context = stream_context_create(['http' => [
        'method' => 'POST', 'timeout' => 3, 'follow_location' => 0,
        'header' => 'Content-Type: application/x-www-form-urlencoded',
        'content' => http_build_query(['secret' => $secret, 'response' => $token]),
    ]]);
    $body = @file_get_contents('https://challenges.cloudflare.com/turnstile/v0/siteverify', false, $context);
    $result = json_decode($body ?: '', true);
    return is_array($result) ? $result : null;
}
