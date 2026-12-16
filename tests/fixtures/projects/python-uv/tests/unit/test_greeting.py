from fixture_python.greeting import greet


def test_greet():
    assert greet(" Ana ") == "Hola, Ana"
