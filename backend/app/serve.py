"""Arranque de producción: uvicorn escuchando en IPv4 e IPv6 a la vez.

`uvicorn --host ::` abre el socket como solo-IPv6 (asyncio activa
IPV6_V6ONLY), y entonces no responde por IPv4. Docker usa IPv4 y la red
privada de Railway puede usar IPv6, así que se abre un socket dual a mano y
se le pasa a uvicorn. Si el sistema no tiene IPv6, cae a IPv4.

Un solo proceso a propósito: APScheduler (vencimiento de reservas) corre
dentro de la app y con varios workers se ejecutaría duplicado.
"""

import os
import socket

import uvicorn


def _socket_dual(puerto: int) -> socket.socket:
    try:
        sock = socket.socket(socket.AF_INET6, socket.SOCK_STREAM)
        sock.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 0)
        direccion = ("::", puerto)
    except OSError:
        sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        direccion = ("0.0.0.0", puerto)
    sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    sock.bind(direccion)
    sock.listen(2048)
    sock.set_inheritable(True)
    return sock


def main() -> None:
    puerto = int(os.environ.get("PORT", "8000"))
    config = uvicorn.Config(
        "app.main:app",
        proxy_headers=True,
        # Detrás de un proxy (nginx en Docker/Railway, el de Render en
        # producción): la IP real del cliente llega en X-Forwarded-For.
        forwarded_allow_ips="*",
    )
    uvicorn.Server(config).run(sockets=[_socket_dual(puerto)])


if __name__ == "__main__":
    main()
