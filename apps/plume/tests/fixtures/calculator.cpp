#include <iostream>
#include <limits>
#include <cctype>

// Simple command‑line calculator supporting +, -, *, / and ^ (power)
// Usage: run the program, then enter expressions like "3 + 4"
// Enter 'q' or 'quit' to exit.

double applyOperator(double lhs, double rhs, char op, bool &valid) {
    switch (op) {
        case '+': return lhs + rhs;
        case '-': return lhs - rhs;
        case '*': return lhs * rhs;
        case '/':
            if (rhs == 0) {
                std::cerr << "Error: Division by zero.\n";
                valid = false;
                return 0;
            }
            return lhs / rhs;
        case '^': {
            double result = 1;
            for (int i = 0; i < static_cast<int>(rhs); ++i)
                result *= lhs;
            return result;
        }
        default:
            std::cerr << "Error: Unknown operator '" << op << "'.\n";
            valid = false;
            return 0;
    }
}

// Trim leading/trailing whitespace from a string
std::string trim(const std::string &s) {
    size_t start = s.find_first_not_of(" \t\r\n");
    if (start == std::string::npos) return "";
    size_t end = s.find_last_not_of(" \t\r\n");
    return s.substr(start, end - start + 1);
}

// Parse a line of the form "<number> <op> <number>"
bool parseExpression(const std::string &line, double &lhs, char &op, double &rhs) {
    std::istringstream iss(line);
    if (!(iss >> lhs)) return false;
    if (!(iss >> op)) return false;
    if (!(iss >> rhs)) return false;
    // Ensure there is no extra garbage
    std::string extra;
    if (iss >> extra) return false;
    return true;
}

int main() {
    std::cout << "Simple C++ Calculator\n";
    std::cout << "Enter expressions like: 3 + 4\n";
    std::cout << "Supported operators: + - * / ^\n";
    std::cout << "Type 'q' or 'quit' to exit.\n\n";

    std::string line;
    while (true) {
        std::cout << "> ";
        if (!std::getline(std::cin, line)) break; // EOF

        line = trim(line);
        if (line.empty()) continue;

        std::string lower = line;
        for (char &c : lower) c = static_cast<char>(std::tolower(c));
        if (lower == "q" || lower == "quit") break;

        double lhs, rhs;
        char op;
        if (!parseExpression(line, lhs, op, rhs)) {
            std::cerr << "Invalid input. Expected format: <num> <op> <num>\n";
            continue;
        }

        bool valid = true;
        double result = applyOperator(lhs, rhs, op, valid);
        if (valid) {
            std::cout << "Result: " << result << "\n";
        }
    }

    std::cout << "Goodbye!\n";
    return 0;
}