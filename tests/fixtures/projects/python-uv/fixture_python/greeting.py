def greet(name: str) -> str:
    name = name.strip()
    greeting = "Hola"
    if not name:
        return greeting  # Sin probar a propósito: la cobertura queda por debajo del 100 %.
    return f"{greeting}, {name}"
