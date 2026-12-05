#include <iostream>
#include <vector>
#include <algorithm>
#include <numeric>

class DataProcessor {
private:
    std::vector<double> data;

public:
    explicit DataProcessor(std::vector<double> inputData) : data(std::move(inputData)) {}

    double calculateMean() const {
        if (data.empty()) return 0.0;
        double sum = std::accumulate(data.begin(), data.end(), 0.0);
        return sum / data.size();
    }

    double calculateMedian() {
        if (data.empty()) return 0.0;
        std::vector<double> sortedData = data;
        std::sort(sortedData.begin(), sortedData.end());
        size_t n = sortedData.size();
        if (n % 2 == 0) {
            return (sortedData[n / 2 - 1] + sortedData[n / 2]) / 2.0;
        } else {
            return sortedData[n / 2];
        }
    }

    void displayStats() const {
        std::cout << "Dataset size: " << data.size() << "
";
        std::cout << "Mean: " << calculateMean() << "
";
    }
};

int main() {
    std::vector<double> samples = {15.5, 42.1, 8.3, 23.9, 42.1, 5.0, 19.4};
    DataProcessor processor(samples);
    processor.displayStats();
    std::cout << "Median: " << processor.calculateMedian() << "
";
    return 0;
}
