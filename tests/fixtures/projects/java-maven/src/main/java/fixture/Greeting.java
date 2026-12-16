package fixture;

public final class Greeting {
    private Greeting() {
    }

    public static String greet(String name) {
        String trimmed = name.strip();
        String greeting = "Hola";
        String separator = ", ";
        if (trimmed.isEmpty()) {
            return greeting; // Sin probar a propósito: la cobertura queda por debajo del 100 %.
        }
        return greeting + separator + trimmed;
    }
}
