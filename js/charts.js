let revenueChart;
let planChart;

document.addEventListener("DOMContentLoaded", async () => {
    window.addEventListener("gympilot-theme-change", updateAnalyticsChartTheme);

    // 1. Verify User Session
    const { data: userData, error: userError } = await supabaseClient.auth.getUser();
    if (userError || !userData.user) {
        alert("Please log in first!");
        window.location.replace("login.html");
        return;
    }

    // 2. Fetch Payments for Monthly Revenue Line Chart
    const { data: payments, error: paymentError } = await supabaseClient
        .from("payments")
        .select("amount, payment_date")
        .order("payment_date", { ascending: true });

    if (!paymentError && payments) {
        renderRevenueChart(payments);
    }

    // 3. Fetch Members for Plan Distribution Doughnut Chart
    const { data: members, error: memberError } = await supabaseClient
        .from("members")
        .select("plandetails");

    if (!memberError && members) {
        renderPlanChart(members);
    }
});

function getAnalyticsChartTheme() {
    const styles = getComputedStyle(document.body);
    const color = (property, fallback) => styles.getPropertyValue(property).trim() || fallback;

    return {
        revenueBackground: color("--gp-chart-revenue-bg", "rgba(34, 197, 94, 0.4)"),
        revenueBorder: color("--gp-chart-revenue-border", "#22c55e"),
        label: color("--gp-chart-label", "#8fa896"),
        grid: color("--gp-chart-grid", "rgba(30, 58, 39, 0.5)"),
        planPalette: [
            color("--gp-chart-plan-1", "#22c55e"),
            color("--gp-chart-plan-2", "#f59e0b"),
            color("--gp-chart-plan-3", "#3b82f6"),
            color("--gp-chart-plan-4", "#ef4444"),
            color("--gp-chart-plan-5", "#a855f7")
        ],
        chartBorder: color("--gp-chart-border", "#111f15")
    };
}

function updateAnalyticsChartTheme() {
    const theme = getAnalyticsChartTheme();

    if (revenueChart) {
        revenueChart.data.datasets[0].backgroundColor = theme.revenueBackground;
        revenueChart.data.datasets[0].borderColor = theme.revenueBorder;
        revenueChart.options.plugins.legend.labels.color = theme.label;
        revenueChart.options.scales.x.ticks.color = theme.label;
        revenueChart.options.scales.x.grid.color = theme.grid;
        revenueChart.options.scales.y.ticks.color = theme.label;
        revenueChart.options.scales.y.grid.color = theme.grid;
        revenueChart.update();
    }

    if (planChart) {
        planChart.data.datasets[0].backgroundColor = theme.planPalette;
        planChart.data.datasets[0].borderColor = theme.chartBorder;
        planChart.options.plugins.legend.labels.color = theme.label;
        planChart.update();
    }
}

// Render Revenue Bar/Line Chart
function renderRevenueChart(payments) {
    const monthlyData = {};

    payments.forEach((p) => {
        if (!p.payment_date) return;
        const month = p.payment_date.substring(0, 7); // Format: YYYY-MM
        monthlyData[month] = (monthlyData[month] || 0) + parseFloat(p.amount || 0);
    });

    const labels = Object.keys(monthlyData);
    const amounts = Object.values(monthlyData);

    const ctx = document.getElementById("revenueChart").getContext("2d");
    const theme = getAnalyticsChartTheme();
    revenueChart = new Chart(ctx, {
        type: "bar",
        data: {
            labels: labels,
            datasets: [{
                label: "Revenue (₹)",
                data: amounts,
                backgroundColor: theme.revenueBackground,
                borderColor: theme.revenueBorder,
                borderWidth: 2,
                borderRadius: 6
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { labels: { color: theme.label, font: { family: "Poppins" } } }
            },
            scales: {
                x: { ticks: { color: theme.label }, grid: { color: theme.grid } },
                y: { ticks: { color: theme.label }, grid: { color: theme.grid } }
            }
        }
    });
}

// Render Membership Plan Distribution Chart
function renderPlanChart(members) {
    const planCounts = {};

    members.forEach((m) => {
        const plan = m.plandetails || "Standard";
        planCounts[plan] = (planCounts[plan] || 0) + 1;
    });

    const labels = Object.keys(planCounts);
    const counts = Object.values(planCounts);

    const ctx = document.getElementById("planChart").getContext("2d");
    const theme = getAnalyticsChartTheme();
    planChart = new Chart(ctx, {
        type: "doughnut",
        data: {
            labels: labels,
            datasets: [{
                data: counts,
                backgroundColor: theme.planPalette,
                borderColor: theme.chartBorder,
                borderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: "bottom",
                    labels: { color: theme.label, font: { family: "Poppins" } }
                }
            }
        }
    });
}