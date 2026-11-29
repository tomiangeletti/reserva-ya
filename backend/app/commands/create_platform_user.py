"""Crea un usuario del panel interno de la plataforma.

Es el único paso que sigue siendo por consola: el primer usuario no puede
crearse desde el panel porque todavía no hay nadie para entrar.
"""
import argparse
from getpass import getpass

from sqlalchemy import select

from ..club_service import ClubProvisioningError, normalize_email
from ..database import SessionLocal
from ..models import PlataformaUsuario
from ..security import hash_password


def main() -> int:
    parser = argparse.ArgumentParser(description="Crea un usuario del panel de la plataforma.")
    parser.add_argument("--email", required=True)
    parser.add_argument("--name", required=True, help="Nombre visible en el panel")
    args = parser.parse_args()

    try:
        email = normalize_email(args.email)
    except ClubProvisioningError as exc:
        print(f"Error: {exc}")
        return 1

    password = getpass("Contraseña: ")
    if len(password) < 12:
        print("Error: la contraseña debe tener al menos 12 caracteres.")
        return 1
    if getpass("Repetí la contraseña: ") != password:
        print("Error: las contraseñas no coinciden.")
        return 1

    with SessionLocal() as db:
        with db.begin():
            if db.scalar(select(PlataformaUsuario).where(PlataformaUsuario.email == email)):
                print(f"Error: ya existe un usuario con el email {email}.")
                return 1
            db.add(
                PlataformaUsuario(
                    email=email,
                    nombre=args.name.strip(),
                    password_hash=hash_password(password),
                )
            )

    print(f"Usuario de plataforma creado: {email}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
