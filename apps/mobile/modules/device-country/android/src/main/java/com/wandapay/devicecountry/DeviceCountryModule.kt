package com.wandapay.devicecountry

import android.content.Context
import android.telephony.TelephonyManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.Currency
import java.util.Locale

/**
 * Where the phone is, for picking a display currency. None of these reads needs a permission.
 */
class DeviceCountryModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("DeviceCountry")

    // In the order Wandapay trusts them: SIM card, mobile network, phone region setting.
    Function("getCountrySignals") { countrySignals() }
  }

  private fun countrySignals(): List<Map<String, String>> {
    val telephony =
      appContext.reactContext?.getSystemService(Context.TELEPHONY_SERVICE) as? TelephonyManager
    val sources: List<Pair<String, String?>> = listOf(
      "sim" to telephony?.simCountryIso,
      "network" to telephony?.networkCountryIso,
      "region" to Locale.getDefault().country,
    )
    return sources.mapNotNull { (source, iso) -> signal(source, iso) }
  }

  /** The ISO country, its name and, when the country has one, its currency. */
  private fun signal(source: String, iso: String?): Map<String, String>? {
    val country = iso?.trim()?.uppercase(Locale.ROOT)?.takeIf { it.length == 2 } ?: return null
    val locale = localeFor(country) ?: return null
    val signal = mutableMapOf("source" to source, "country" to country)
    locale.displayCountry.takeIf { it.isNotBlank() }?.let { signal["countryName"] = it }
    currencyFor(locale)?.let { signal["currency"] = it }
    return signal
  }

  private fun localeFor(country: String): Locale? =
    try {
      Locale.Builder().setRegion(country).build()
    } catch (e: Exception) {
      null
    }

  private fun currencyFor(locale: Locale): String? =
    try {
      Currency.getInstance(locale)?.currencyCode
    } catch (e: Exception) {
      null
    }
}
