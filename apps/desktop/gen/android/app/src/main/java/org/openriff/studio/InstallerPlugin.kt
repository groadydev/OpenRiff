package org.openriff.studio

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import androidx.activity.result.ActivityResult
import androidx.core.content.FileProvider
import app.tauri.annotation.ActivityCallback
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.Plugin
import java.io.File

@InvokeArg
class InstallArgs {
  lateinit var path: String
}

/** Opens a downloaded update with Android's installer. `update.rs` has already checked it. */
@TauriPlugin
class InstallerPlugin(private val activity: Activity) : Plugin(activity) {
  @Command
  fun install(invoke: Invoke) {
    if (activity.packageManager.canRequestPackageInstalls()) return open(invoke)
    // Android wants the person to allow each app that installs others, once.
    val settings = Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${activity.packageName}"))
    startActivityForResult(invoke, settings, "allowed")
  }

  @ActivityCallback
  fun allowed(invoke: Invoke, @Suppress("UNUSED_PARAMETER") result: ActivityResult) {
    if (activity.packageManager.canRequestPackageInstalls()) open(invoke)
    else invoke.reject("Android needs your permission to install updates from OpenRiff.")
  }

  private fun open(invoke: Invoke) {
    val file = File(invoke.parseArgs(InstallArgs::class.java).path)
    val address = FileProvider.getUriForFile(activity, "${activity.packageName}.fileprovider", file)
    activity.startActivity(
      Intent(Intent.ACTION_VIEW)
        .setDataAndType(address, "application/vnd.android.package-archive")
        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
    )
    invoke.resolve()
  }
}
