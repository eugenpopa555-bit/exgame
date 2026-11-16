package app.exgame.android.calls

import android.content.Context
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.view.Gravity
import android.widget.Button
import android.widget.TextView

internal object Ui {
    const val BG = 0xFF070A14.toInt()        // navy-black
    const val VIOLET = 0xFF7C3AED.toInt()
    const val BLUE = 0xFF38BDF8.toInt()
    const val GREEN = 0xFF16A34A.toInt()
    const val RED = 0xFFDC2626.toInt()
    const val MUTED = 0xFF1E2438.toInt()

    fun dp(c: Context, v: Int) = (v * c.resources.displayMetrics.density).toInt()

    fun text(c: Context, value: String, size: Float, color: Int = Color.WHITE, bold: Boolean = false) = TextView(c).apply {
        text = value; textSize = size; setTextColor(color); gravity = Gravity.CENTER
        if (bold) typeface = Typeface.DEFAULT_BOLD
    }

    fun round(c: Context, label: String, color: Int, size: Int = 64) = Button(c).apply {
        text = label; textSize = 13f; setTextColor(Color.WHITE); isAllCaps = false
        background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(color) }
        val px = dp(c, size); minimumWidth = px; minimumHeight = px; width = px; height = px
    }

    fun avatar(c: Context, name: String) = TextView(c).apply {
        text = name.take(2).uppercase(); textSize = 40f; setTextColor(Color.WHITE); gravity = Gravity.CENTER
        typeface = Typeface.DEFAULT_BOLD
        background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(VIOLET); setStroke(dp(c, 3), BLUE) }
    }
}
