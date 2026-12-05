#include <string>
#include <cctype>
#include <cmath>
#include <limits>

enum class TokenType { Number, Plus, Minus, Multiply, Divide, Power, Modulo, LParen, RParen, End, Invalid };

struct Token {
    TokenType type;
    double value = 0.0;
};

class Lexer {
    std::string input;
    size_t pos = 0;
public:
    explicit Lexer(std::string s) : input(std::move(s)) {}

    Token next() {
        skipWhitespace();
        if (pos >= input.size()) return {TokenType::End};

        char c = input[pos++];
        switch (c) {
            case '+': return {TokenType::Plus};
            case '-': return {TokenType::Minus};
            case '*': 
                if (pos < input.size() && input[pos] == '*') { pos++; return {TokenType::Power}; }
                return {TokenType::Multiply};
            case '/': return {TokenType::Divide};
            case '%': return {TokenType::Modulo};
            case '(': return {TokenType::LParen};
            case ')': return {TokenType::RParen};
            default:
                if (std::isdigit(c) || c == '.') {
                    pos--;
                    return parseNumber();
                }
                return {TokenType::Invalid};
        }
    }

private:
    void skipWhitespace() {
        while (pos < input.size() && std::isspace(static_cast<unsigned char>(input[pos]))) pos++;
    }

    Token parseNumber() {
        size_t start = pos;
        bool hasDot = false;
        while (pos < input.size()) {
            char c = input[pos];
            if (std::isdigit(static_cast<unsigned char>(c))) { pos++; continue; }
            if (c == '.' && !hasDot) { hasDot = true; pos++; continue; }
            break;
        }
        double val = std::stod(input.substr(start, pos - start));
        return {TokenType::Number, val};
    }
};

class Parser {
    Lexer lexer;
    Token current;
public:
    explicit Parser(std::string s) : lexer(std::move(s)) { current = lexer.next(); }

    double parse() {
        double result = parseExpression();
        if (current.type != TokenType::End) throw std::runtime_error("Unexpected token at end of input");
        return result;
    }

private:
    void eat(TokenType t) {
        if (current.type == t) current = lexer.next();
        else throw std::runtime_error("Expected token " + tokenName(t) + " but got " + tokenName(current.type));
    }

    double parseExpression() {
        double left = parseTerm();
        while (current.type == TokenType::Plus || current.type == TokenType::Minus) {
            TokenType op = current.type;
            eat(op);
            double right = parseTerm();
            if (op == TokenType::Plus) left += right;
            else left -= right;
        }
        return left;
    }

    double parseTerm() {
        double left = parsePower();
        while (current.type == TokenType::Multiply || current.type == TokenType::Divide || current.type == TokenType::Modulo) {
            TokenType op = current.type;
            eat(op);
            double right = parsePower();
            switch (op) {
                case TokenType::Multiply: left *= right; break;
                case TokenType::Divide:
                    if (right == 0) throw std::runtime_error("Division by zero");
                    left /= right; break;
                case TokenType::Modulo:
                    if (right == 0) throw std::runtime_error("Modulo by zero");
                    left = std::fmod(left, right); break;
                default: break;
            }
        }
        return left;
    }

    double parsePower() {
        double left = parseFactor();
        if (current.type == TokenType::Power) {
            eat(TokenType::Power);
            double right = parsePower();
            left = std::pow(left, right);
        }
        return left;
    }

    double parseFactor() {
        if (current.type == TokenType::Number) {
            double val = current.value;
            eat(TokenType::Number);
            return val;
        }
        if (current.type == TokenType::Minus) {
            eat(TokenType::Minus);
            return -parseFactor();
        }
        if (current.type == TokenType::Plus) {
            eat(TokenType::Plus);
            return parseFactor();
        }
        if (current.type == TokenType::LParen) {
            eat(TokenType::LParen);
            double val = parseExpression();
            eat(TokenType::RParen);
            return val;
        }
        throw std::runtime_error("Expected number, '(', or unary operator");
    }

    static std::string tokenName(TokenType t) {
        switch (t) {
            case TokenType::Number: return "number";
            case TokenType::Plus: return "+";
            case TokenType::Minus: return "-";
            case TokenType::Multiply: return "*";
            case TokenType::Divide: return "/";
            case TokenType::Power: return "**";
            case TokenType::Modulo: return "%";
            case TokenType::LParen: return "(";
            case TokenType::RParen: return ")";
            case TokenType::End: return "end";
            default: return "invalid";
        }
    }
};

int main() {
    std::cout << "=== C++ Calculator ===\
";
    std::cout << "Supported: + - * / % ** (power) and parentheses\
";
    std::cout << "Type 'quit' or 'exit' to leave.\
\
";

    std::string line;
    while (true) {
        std::cout << "> ";
        if (!std::getline(std::cin, line)) break;
        if (line == "quit" || line == "exit") break;
        if (line.empty()) continue;

        try {
            Parser parser(line);
            double result = parser.parse();
            if (std::fabs(result - std::llround(result)) < 1e-12)
                std::cout << std::llround(result) << "\
";
            else
                std::cout << result << "\
";
        } catch (const std::exception& e) {
            std::cerr << "Error: " << e.what() << "\
";
        }
    }
    std::cout << "Goodbye!\
";
    return 0;
}"