new Chart(canvasElement, {
  type: "pie",
  data: {
    labels: ["Remaining", "Spent"],
    datasets: [{ data: [remainingAmount, spentAmount] }]
  }
});