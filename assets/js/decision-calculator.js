(function () {
  "use strict";
  var MODELS = ["payback", "buy_vs_rent", "battery_payback", "heat_pump", "ev_running_cost"];
  var INPUT_ORDER = {
    payback: ["upfront_cost", "annual_savings", "energy_inflation_pct", "degradation_pct", "maintenance_cost", "discount_rate_pct", "horizon_years"],
    buy_vs_rent: ["deposit", "mortgage_rate_pct", "mortgage_term_years", "house_price", "house_price_growth_pct", "rent_monthly", "rent_growth_pct", "investment_return_pct", "horizon_years", "buying_costs", "selling_costs_pct", "maintenance_pct"],
    battery_payback: ["capacity_kwh", "cost_per_kwh", "cycles_per_year", "round_trip_efficiency_pct", "tariff_spread_p_per_kwh", "degradation_pct", "maintenance_cost", "discount_rate_pct", "horizon_years"],
    heat_pump: ["annual_heat_demand_kwh", "spf", "electricity_price_p_per_kwh", "gas_price_p_per_kwh", "boiler_efficiency_pct", "upfront_cost_heat_pump", "upfront_cost_boiler", "heat_pump_maintenance", "boiler_maintenance", "discount_rate_pct", "horizon_years"],
    ev_running_cost: ["annual_miles", "kwh_per_100_miles", "home_charging_price_p_per_kwh", "public_charging_price_p_per_kwh", "home_charging_share_pct", "petrol_price_p_per_litre", "petrol_mpg"]
  };
  var SPECS = {
    payback: {
      upfront_cost: { required: true, min: 0 },
      annual_savings: { required: true, min: 0 },
      energy_inflation_pct: { default: 0, min: -50, max: 100 },
      degradation_pct: { default: 0, min: 0, max: 100 },
      maintenance_cost: { default: 0, min: 0 },
      discount_rate_pct: { default: 0, min: -50, max: 100 },
      horizon_years: { default: 25, integer: true, min: 1, max: 40 }
    },
    buy_vs_rent: {
      deposit: { required: true, min: 0 },
      mortgage_rate_pct: { required: true, min: 0, max: 30 },
      mortgage_term_years: { required: true, integer: true, min: 1, max: 40 },
      house_price: { required: true, gt: 0 },
      house_price_growth_pct: { required: true, min: -50, max: 100 },
      rent_monthly: { required: true, min: 0 },
      rent_growth_pct: { required: true, min: -50, max: 100 },
      investment_return_pct: { required: true, min: -50, max: 100 },
      horizon_years: { default: 25, integer: true, min: 1, max: 40 },
      buying_costs: { default: 0, min: 0 },
      selling_costs_pct: { default: 0, min: 0, max: 20 },
      maintenance_pct: { default: 1.0, min: 0, max: 10 }
    },
    battery_payback: {
      capacity_kwh: { required: true, gt: 0, max: 100 },
      cost_per_kwh: { required: true, min: 0 },
      cycles_per_year: { required: true, min: 0, max: 730 },
      round_trip_efficiency_pct: { default: 88, gt: 0, max: 100 },
      tariff_spread_p_per_kwh: { required: true, min: 0, max: 100 },
      degradation_pct: { default: 2, min: 0, max: 100 },
      maintenance_cost: { default: 0, min: 0 },
      discount_rate_pct: { default: 0, min: -50, max: 100 },
      horizon_years: { default: 15, integer: true, min: 1, max: 40 }
    },
    heat_pump: {
      annual_heat_demand_kwh: { required: true, gt: 0, max: 100000 },
      spf: { required: true, gt: 0, max: 10 },
      electricity_price_p_per_kwh: { required: true, min: 0, max: 200 },
      gas_price_p_per_kwh: { required: true, min: 0, max: 200 },
      boiler_efficiency_pct: { default: 85, gt: 0, max: 100 },
      upfront_cost_heat_pump: { required: true, min: 0 },
      upfront_cost_boiler: { default: 0, min: 0 },
      heat_pump_maintenance: { default: 0, min: 0 },
      boiler_maintenance: { default: 0, min: 0 },
      discount_rate_pct: { default: 0, min: -50, max: 100 },
      horizon_years: { default: 10, integer: true, min: 1, max: 40 }
    },
    ev_running_cost: {
      annual_miles: { required: true, min: 0, max: 100000 },
      kwh_per_100_miles: { required: true, gt: 0, max: 100 },
      home_charging_price_p_per_kwh: { required: true, min: 0, max: 200 },
      public_charging_price_p_per_kwh: { required: true, min: 0, max: 200 },
      home_charging_share_pct: { default: 100, min: 0, max: 100 },
      petrol_price_p_per_litre: { default: 155, min: 0, max: 500 },
      petrol_mpg: { default: 40, gt: 0, max: 150 }
    }
  };

  function round2(value) {
    if (value === null || value === undefined || !isFinite(value)) {
      return null;
    }
    var sign = value < 0 ? -1 : 1;
    var rounded = sign * Math.floor(Math.abs(value) * 100 + 0.5) / 100;
    return rounded === 0 ? 0 : rounded;
  }

  function resolveInputs(model, inputs) {
    if (MODELS.indexOf(model) === -1) {
      throw new Error("unknown model: " + model);
    }
    if (inputs === null || typeof inputs !== "object") {
      throw new Error("inputs must be an object");
    }
    var specs = SPECS[model];
    var keys = Object.keys(inputs);
    for (var j = 0; j < keys.length; j += 1) {
      if (!Object.prototype.hasOwnProperty.call(specs, keys[j])) {
        throw new Error("unknown input: " + keys[j]);
      }
    }
    var resolved = {};
    var order = INPUT_ORDER[model];
    for (var i = 0; i < order.length; i += 1) {
      var key = order[i];
      var spec = specs[key];
      var value;
      if (Object.prototype.hasOwnProperty.call(inputs, key) && inputs[key] !== undefined) {
        value = inputs[key];
      } else if (spec.required) {
        throw new Error("missing required input: " + key);
      } else {
        value = spec.default;
      }
      if (typeof value !== "number" || !isFinite(value)) {
        throw new Error("input must be a number: " + key);
      }
      if (spec.integer && Math.floor(value) !== value) {
        throw new Error("input must be a whole number: " + key);
      }
      if (spec.min !== undefined && value < spec.min) {
        throw new Error("input below minimum: " + key);
      }
      if (spec.max !== undefined && value > spec.max) {
        throw new Error("input above maximum: " + key);
      }
      if (spec.gt !== undefined && value <= spec.gt) {
        throw new Error("input out of range: " + key);
      }
      resolved[key] = value;
    }
    if (model === "buy_vs_rent" && resolved.deposit > resolved.house_price) {
      throw new Error("deposit must not exceed house_price");
    }
    return resolved;
  }

  function computePayback(inp) {
    var H = inp.horizon_years;
    var U = inp.upfront_cost;
    var A = inp.annual_savings;
    var i = inp.energy_inflation_pct / 100;
    var d = inp.degradation_pct / 100;
    var m = inp.maintenance_cost;
    var r = inp.discount_rate_pct / 100;
    var cumulative = 0;
    var npv = 0;
    var totalSavings = 0;
    var totalMaintenance = 0;
    var net1 = null;
    for (var t = 1; t <= H; t += 1) {
      var savings = A * Math.pow(1 + i, t - 1) * Math.pow(1 - d, t - 1);
      var net = savings - m;
      cumulative += net;
      npv += net / Math.pow(1 + r, t);
      totalSavings += savings;
      totalMaintenance += m;
      if (t === 1) {
        net1 = net;
      }
    }
    var simple = null;
    if (U <= 0) {
      simple = 0;
    } else if (net1 === null || net1 <= 0) {
      simple = null;
    } else {
      var S = 0;
      var found = false;
      for (var k = 1; k <= H; k += 1) {
        var savingsK = A * Math.pow(1 + i, k - 1) * Math.pow(1 - d, k - 1);
        var netK = savingsK - m;
        var nextS = S + netK;
        if (nextS >= U) {
          simple = (k - 1) + (U - S) / netK;
          found = true;
          break;
        }
        S = nextS;
      }
      if (!found) {
        simple = null;
      }
    }
    var tco = U + totalMaintenance - totalSavings;
    return {
      simple_payback_years: simple === null ? null : round2(simple),
      cumulative_net_benefit: round2(cumulative),
      npv: round2(npv),
      tco: round2(tco)
    };
  }

  function computeBuyVsRent(inp) {
    var H = inp.horizon_years;
    var D = inp.deposit;
    var HP = inp.house_price;
    var P = Math.max(0, HP - D);
    var term = inp.mortgage_term_years;
    var n = term * 12;
    var rm = inp.mortgage_rate_pct / 100 / 12;
    var g = inp.house_price_growth_pct / 100;
    var rg = inp.rent_growth_pct / 100;
    var ir = inp.investment_return_pct / 100;
    var maint = inp.maintenance_pct / 100 * HP;
    var BC = inp.buying_costs;
    var SC = inp.selling_costs_pct / 100;
    var R = inp.rent_monthly;
    var M;
    if (rm === 0) {
      M = P / n;
    } else {
      M = P * rm / (1 - Math.pow(1 + rm, -n));
    }
    var cumulativeMortgage = 0;
    var cumulativeRent = 0;
    var buyH = 0;
    var rentH = 0;
    var breakEven = null;
    for (var k = 1; k <= H; k += 1) {
      if (k <= term) {
        cumulativeMortgage += 12 * M;
      }
      var rentT = R * 12 * Math.pow(1 + rg, k - 1);
      cumulativeRent += rentT;
      var V = HP * Math.pow(1 + g, k);
      var B;
      if (k >= term) {
        B = 0;
      } else if (rm === 0) {
        B = Math.max(0, P - M * 12 * k);
      } else {
        var factor = Math.pow(1 + rm, 12 * k);
        B = Math.max(0, P * factor - M * (factor - 1) / rm);
      }
      var buyK = D + BC + cumulativeMortgage + k * maint + SC * V - (V - B);
      var invK = D * (Math.pow(1 + ir, k) - 1);
      var rentK = cumulativeRent - invK;
      if (breakEven === null && buyK < rentK) {
        breakEven = k;
      }
      if (k === H) {
        buyH = buyK;
        rentH = rentK;
      }
    }
    var rawDifference = rentH - buyH;
    var difference = round2(rawDifference);
    var cheaper = "equal";
    if (difference > 0) {
      cheaper = "buy";
    } else if (difference < 0) {
      cheaper = "rent";
    }
    return {
      net_cost_buying: round2(buyH),
      net_cost_renting: round2(rentH),
      difference: difference,
      cheaper_option: cheaper,
      break_even_year: breakEven
    };
  }

  function computeBatteryPayback(inp) {
    var H = inp.horizon_years;
    var U = inp.capacity_kwh * inp.cost_per_kwh;
    var throughput = inp.capacity_kwh * inp.cycles_per_year * (inp.round_trip_efficiency_pct / 100);
    var A = throughput * (inp.tariff_spread_p_per_kwh / 100);
    var d = inp.degradation_pct / 100;
    var m = inp.maintenance_cost;
    var r = inp.discount_rate_pct / 100;
    var cumulative = 0;
    var npv = 0;
    var totalSavings = 0;
    var totalMaintenance = 0;
    var net1 = null;
    for (var t = 1; t <= H; t += 1) {
      var savings = A * Math.pow(1 - d, t - 1);
      var net = savings - m;
      cumulative += net;
      npv += net / Math.pow(1 + r, t);
      totalSavings += savings;
      totalMaintenance += m;
      if (t === 1) {
        net1 = net;
      }
    }
    var simple = null;
    if (U <= 0) {
      simple = 0;
    } else if (net1 === null || net1 <= 0) {
      simple = null;
    } else {
      var S = 0;
      var found = false;
      for (var k = 1; k <= H; k += 1) {
        var savingsK = A * Math.pow(1 - d, k - 1);
        var netK = savingsK - m;
        var nextS = S + netK;
        if (nextS >= U) {
          simple = (k - 1) + (U - S) / netK;
          found = true;
          break;
        }
        S = nextS;
      }
      if (!found) {
        simple = null;
      }
    }
    var tco = U + totalMaintenance - totalSavings;
    return {
      upfront_cost: round2(U),
      annual_savings_year1: round2(A),
      simple_payback_years: simple === null ? null : round2(simple),
      cumulative_net_benefit: round2(cumulative),
      npv: round2(npv),
      tco: round2(tco)
    };
  }

  function computeHeatPump(inp) {
    var H = inp.horizon_years;
    var demand = inp.annual_heat_demand_kwh;
    var hpKwh = demand / inp.spf;
    var hpRunning = hpKwh * (inp.electricity_price_p_per_kwh / 100) + inp.heat_pump_maintenance;
    var gasKwh = demand / (inp.boiler_efficiency_pct / 100);
    var boilerRunning = gasKwh * (inp.gas_price_p_per_kwh / 100) + inp.boiler_maintenance;
    var annualSaving = boilerRunning - hpRunning;
    var incrementalUpfront = inp.upfront_cost_heat_pump - inp.upfront_cost_boiler;
    var breakEvenSpf = null;
    var denom = boilerRunning - inp.heat_pump_maintenance;
    if (denom > 0) {
      breakEvenSpf = (demand * (inp.electricity_price_p_per_kwh / 100)) / denom;
    }
    var r = inp.discount_rate_pct / 100;
    var cumulative = 0;
    var npv = 0;
    for (var t = 1; t <= H; t += 1) {
      cumulative += annualSaving;
      npv += annualSaving / Math.pow(1 + r, t);
    }
    var simple = null;
    if (incrementalUpfront <= 0) {
      simple = 0;
    } else if (annualSaving <= 0) {
      simple = null;
    } else {
      var S = 0;
      var found = false;
      for (var k = 1; k <= H; k += 1) {
        var nextS = S + annualSaving;
        if (nextS >= incrementalUpfront) {
          simple = (k - 1) + (incrementalUpfront - S) / annualSaving;
          found = true;
          break;
        }
        S = nextS;
      }
      if (!found) {
        simple = null;
      }
    }
    var tco = incrementalUpfront - cumulative;
    return {
      heat_pump_running_cost: round2(hpRunning),
      boiler_running_cost: round2(boilerRunning),
      annual_saving: round2(annualSaving),
      break_even_spf: breakEvenSpf === null ? null : round2(breakEvenSpf),
      incremental_upfront_cost: round2(incrementalUpfront),
      simple_payback_years: simple === null ? null : round2(simple),
      cumulative_net_benefit: round2(cumulative),
      npv: round2(npv),
      tco: round2(tco)
    };
  }

  function computeEvRunningCost(inp) {
    var kwh = (inp.annual_miles / 100) * inp.kwh_per_100_miles;
    var blended = (inp.home_charging_share_pct * inp.home_charging_price_p_per_kwh +
      (100 - inp.home_charging_share_pct) * inp.public_charging_price_p_per_kwh) / 100;
    var evCost = kwh * (blended / 100);
    var litres = (inp.annual_miles / inp.petrol_mpg) * 4.54609;
    var petrolCost = litres * (inp.petrol_price_p_per_litre / 100);
    var saving = petrolCost - evCost;
    var evPerMile = inp.annual_miles > 0 ? (evCost * 100) / inp.annual_miles : 0;
    var petrolPerMile = inp.annual_miles > 0 ? (petrolCost * 100) / inp.annual_miles : 0;
    return {
      annual_kwh: round2(kwh),
      blended_electricity_price_p_per_kwh: round2(blended),
      ev_running_cost_year: round2(evCost),
      petrol_running_cost_year: round2(petrolCost),
      annual_saving: round2(saving),
      ev_cost_per_mile_p: round2(evPerMile),
      petrol_cost_per_mile_p: round2(petrolPerMile)
    };
  }

  function compute(model, inputs) {
    var resolved = resolveInputs(model, inputs);
    if (model === "payback") {
      return computePayback(resolved);
    }
    if (model === "buy_vs_rent") {
      return computeBuyVsRent(resolved);
    }
    if (model === "battery_payback") {
      return computeBatteryPayback(resolved);
    }
    if (model === "ev_running_cost") {
      return computeEvRunningCost(resolved);
    }
    return computeHeatPump(resolved);
  }

  if (typeof window !== "undefined") {
    window.DecisionCalculator = {
      compute: function (model, inputs) {
        return compute(model, inputs);
      },
      models: ["payback", "buy_vs_rent", "battery_payback", "heat_pump", "ev_running_cost"]
    };
  } else if (typeof globalThis !== "undefined") {
    globalThis.DecisionCalculator = {
      compute: function (model, inputs) {
        return compute(model, inputs);
      },
      models: ["payback", "buy_vs_rent", "battery_payback", "heat_pump", "ev_running_cost"]
    };
  }
  if (typeof document === "undefined") {
    return;
  }
  function initSection(section) {
  if (!section || !section.querySelector) {
    return;
  }
  var model = section.getAttribute("data-model");
  var currency = section.getAttribute("data-currency") || "";
  var form = section.querySelector("form.dc-form");
  var resultBox = section.querySelector(".dc-results");
  if (!form || !resultBox) {
    return;
  }
  function formatMoney(value) {
    if (value === null || value === undefined) {
      return "n/a";
    }
    var text = value.toFixed(2);
    if (text === "-0.00") {
      text = "0.00";
    }
    return currency ? currency + " " + text : text;
  }
  function setText(key, text) {
    var nodes = section.querySelectorAll('[data-dc-output="' + key + '"]');
    for (var i = 0; i < nodes.length; i += 1) {
      nodes[i].textContent = text;
    }
  }
  function readInputs() {
    var inputs = {};
    var elements = form.querySelectorAll("input[name]");
    for (var i = 0; i < elements.length; i += 1) {
      var el = elements[i];
      var name = el.getAttribute("name");
      var raw = String(el.value).trim();
      inputs[name] = raw === "" ? NaN : Number(raw);
    }
    return inputs;
  }
  function updateResults(out, inp) {
    var status = section.querySelector(".dc-status");
    if (model === "payback") {
      var paybackText = out.simple_payback_years === null
        ? "Not reached within " + inp.horizon_years + " years"
        : out.simple_payback_years.toFixed(2) + " years";
      setText("simple_payback_years", paybackText);
      setText("cumulative_net_benefit", formatMoney(out.cumulative_net_benefit));
      setText("npv", formatMoney(out.npv));
      setText("tco", formatMoney(out.tco));
    } else if (model === "buy_vs_rent") {
      setText("net_cost_buying", formatMoney(out.net_cost_buying));
      setText("net_cost_renting", formatMoney(out.net_cost_renting));
      setText("difference", formatMoney(out.difference));
      setText("break_even_year", out.break_even_year === null
        ? "No break-even within " + inp.horizon_years + " years"
        : "Year " + out.break_even_year);
      var verdict;
      if (out.cheaper_option === "buy") {
        verdict = "Buying is cheaper by " + formatMoney(Math.abs(out.difference)) + " over " + inp.horizon_years + " years.";
      } else if (out.cheaper_option === "rent") {
        verdict = "Renting is cheaper by " + formatMoney(Math.abs(out.difference)) + " over " + inp.horizon_years + " years.";
      } else {
        verdict = "Both options cost the same over " + inp.horizon_years + " years.";
      }
      setText("verdict", verdict);
    } else if (model === "battery_payback") {
      setText("upfront_cost", formatMoney(out.upfront_cost));
      setText("annual_savings_year1", formatMoney(out.annual_savings_year1));
      setText("simple_payback_years", out.simple_payback_years === null
        ? "Not reached within " + inp.horizon_years + " years"
        : out.simple_payback_years.toFixed(2) + " years");
      setText("cumulative_net_benefit", formatMoney(out.cumulative_net_benefit));
      setText("npv", formatMoney(out.npv));
      setText("tco", formatMoney(out.tco));
      var batteryVerdict = out.simple_payback_years === null
        ? "The battery does not pay back within " + inp.horizon_years + " years on these inputs."
        : "The battery pays back in " + out.simple_payback_years.toFixed(2) + " years on these inputs.";
      setText("verdict", batteryVerdict);
    } else if (model === "ev_running_cost") {
      setText("annual_kwh", out.annual_kwh === null ? "n/a" : out.annual_kwh.toFixed(2));
      setText("blended_electricity_price_p_per_kwh", out.blended_electricity_price_p_per_kwh === null ? "n/a" : out.blended_electricity_price_p_per_kwh.toFixed(2));
      setText("ev_running_cost_year", formatMoney(out.ev_running_cost_year));
      setText("petrol_running_cost_year", formatMoney(out.petrol_running_cost_year));
      setText("annual_saving", formatMoney(out.annual_saving));
      setText("ev_cost_per_mile_p", out.ev_cost_per_mile_p === null ? "n/a" : out.ev_cost_per_mile_p.toFixed(2) + "p");
      setText("petrol_cost_per_mile_p", out.petrol_cost_per_mile_p === null ? "n/a" : out.petrol_cost_per_mile_p.toFixed(2) + "p");
      var evVerdict;
      if (out.annual_saving > 0) {
        evVerdict = "The electric car is cheaper to run by " + formatMoney(out.annual_saving) + " a year.";
      } else if (out.annual_saving < 0) {
        evVerdict = "The petrol car is cheaper to run by " + formatMoney(Math.abs(out.annual_saving)) + " a year.";
      } else {
        evVerdict = "The electric and petrol cars cost the same to run.";
      }
      setText("verdict", evVerdict);
    } else {
      setText("heat_pump_running_cost", formatMoney(out.heat_pump_running_cost));
      setText("boiler_running_cost", formatMoney(out.boiler_running_cost));
      setText("annual_saving", formatMoney(out.annual_saving));
      setText("break_even_spf", out.break_even_spf === null ? "n/a" : out.break_even_spf.toFixed(2));
      setText("incremental_upfront_cost", formatMoney(out.incremental_upfront_cost));
      setText("simple_payback_years", out.simple_payback_years === null
        ? "Not reached within " + inp.horizon_years + " years"
        : out.simple_payback_years.toFixed(2) + " years");
      setText("cumulative_net_benefit", formatMoney(out.cumulative_net_benefit));
      setText("npv", formatMoney(out.npv));
      setText("tco", formatMoney(out.tco));
      var heatPumpVerdict;
      if (out.annual_saving > 0) {
        heatPumpVerdict = "The heat pump is cheaper to run by " + formatMoney(out.annual_saving) + " a year.";
      } else if (out.annual_saving < 0) {
        heatPumpVerdict = "The gas boiler is cheaper to run by " + formatMoney(Math.abs(out.annual_saving)) + " a year.";
      } else {
        heatPumpVerdict = "The heat pump and gas boiler cost the same to run.";
      }
      setText("verdict", heatPumpVerdict);
    }
    if (status) {
      status.textContent = "";
    }
  }
  function recalculate() {
    try {
      var inputs = readInputs();
      var out = compute(model, inputs);
      updateResults(out, inputs);
    } catch (err) {
      var status = section.querySelector(".dc-status");
      if (status) {
        status.textContent = "Please enter valid numbers for every field.";
      }
    }
  }
  form.addEventListener("input", recalculate);
  form.addEventListener("change", recalculate);
  form.addEventListener("submit", function (event) {
    event.preventDefault();
    recalculate();
  });
  var presetButtons = section.querySelectorAll(".dc-preset");
  if (presetButtons.length) {
    var presetData = [];
    try {
      presetData = JSON.parse(section.getAttribute("data-presets") || "[]");
    } catch (err) {
      presetData = [];
    }
    for (var p = 0; p < presetButtons.length; p += 1) {
      presetButtons[p].addEventListener("click", function (event) {
        var index = Number(event.currentTarget.getAttribute("data-dc-preset-index"));
        var preset = presetData[index];
        if (!preset || !preset.inputs) {
          return;
        }
        var keys = Object.keys(preset.inputs);
        for (var q = 0; q < keys.length; q += 1) {
          var input = form.querySelector('input[name="' + keys[q] + '"]');
          if (input) {
            input.value = preset.inputs[keys[q]];
          }
        }
        recalculate();
      });
    }
  }
  }
  var currentScript = document.currentScript;
  var currentSection = currentScript && currentScript.parentNode;
  if (
    currentSection &&
    currentSection.querySelector &&
    currentSection.getAttribute &&
    currentSection.getAttribute("data-model")
  ) {
    initSection(currentSection);
  } else {
    var calculatorSections = document.querySelectorAll("section.decision-calculator");
    for (var calculatorIndex = 0; calculatorIndex < calculatorSections.length; calculatorIndex += 1) {
      initSection(calculatorSections[calculatorIndex]);
    }
  }
})();
