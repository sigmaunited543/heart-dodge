"""Telegram launcher for Heart Dodge. The RPG runs in the browser/Mini App."""
import os
from telegram import Update, InlineKeyboardButton, InlineKeyboardMarkup, WebAppInfo
from telegram.ext import Application, CommandHandler, CallbackQueryHandler, ContextTypes

TOKEN = os.getenv("9172342381:AAEpNiHNep5sb7hfYLBqLPcm5LgUdlWM6Xk")
WEBAPP_URL = os.getenv("WEBAPP_URL", "https://sigmaunited543.github.io/heart-dodge/webapp/")

def menu():
    return InlineKeyboardMarkup([
        [InlineKeyboardButton("♥ Открыть Heart Dodge", web_app=WebAppInfo(url=WEBAPP_URL))],
        [InlineKeyboardButton("📖 Правила и сюжет", callback_data="rules")],
    ])

async def start(update: Update, context: ContextTypes.DEFAULT_TYPE):
    await update.message.reply_text(
        "♥ HEART DODGE — ЭХО ПУСТОТЫ\n\n"
        "Сердце мира расколото. Выбери расу, исследуй огромный материк и морские острова, "
        "собери осколки и сразись с хранителями Пустоты.\n\n"
        "🛡 Бой в реальном времени, броня и оружие\n"
        "✦ Четыре расы и навыки до 100-го уровня\n"
        "☾ День и ночь, четыре времени года\n"
        "⚒ Кузницы, крафт, корабли и собственный альянс\n"
        "🌐 Совместный мир через отдельный игровой сервер\n\n"
        "Нажми кнопку, чтобы начать путешествие.", reply_markup=menu())

async def handle_rules(update: Update, context: ContextTypes.DEFAULT_TYPE):
    query = update.callback_query
    await query.answer()
    await query.edit_message_text(
        "📖 ПРАВИЛА\n\n"
        "📱 Движение: стрелки на экране или касание земли. "
        "Кнопка атаки — удар/выстрел, щит — удерживать блок, E — войти / поговорить. "
        "Зелье восстанавливает HP. Навыки открываются на 5, 15, 35, 65 и 100 уровнях.\n\n"
        "💻 WASD/стрелки, ЛКМ — атака, ПКМ — блок, E — действие, Q — зелье, 1–5 — навыки.\n\n"
        "🪙 Обычный/редкий/эпический/легендарный/мифический монстр: 2/6/12/24/40 шекелей.\n"
        "Офлайн-прогресс — локальный; совместный — серверный в SQLite.", reply_markup=menu())

def main():
    if not TOKEN:
        raise RuntimeError("Не задана переменная окружения BOT_TOKEN.")
    app = Application.builder().token(TOKEN).build()
    app.add_handler(CommandHandler("start", start))
    app.add_handler(CallbackQueryHandler(handle_rules, pattern="^rules$"))
    print("HEART DODGE RPG v6 запущен!")
    app.run_polling()

if __name__ == "__main__":
    main()
