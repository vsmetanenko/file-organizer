# file-organizer

### `scan` - скан
Сканує директорію та виводить детальну статистику

```bash
node file-organizer.js scan /path/to/directory

Приклад bash:
node file-organizer.js scan "C:\Users\Admin\Desktop"

```

---

### `duplicates` - пошук дублікатів

Знаходить файли з однаковим вмістом.

```bash
node file-organizer.js duplicates /path/to/directory

Приклад bash:
node file-organizer.js duplicates "C:\Users\Admin\Downloads"
```

---

### `organize` - сортування файлів по категоріях

Копіює файли і розносить по папках:  
`Documents`, `Images`, `Archives`, `Code`, `Videos`, `Other`
При конфлікті назв: `file(1).pdf`, `file(2).pdf`

```bash
node file-organizer.js organize /source/dir --output /target/dir

Приклад bash:
node file-organizer.js organize "C:\Users\Admin\Downloads" --output "C:\Users\Admin\Desktop\Downloads"
```
---

### `cleanup` - видалення старих файлів

Знаходить файли, які не змінювались довше за вказану кількість днів.  
Без `--confirm` - лише перегляд
 З `--confirm` - видалення.

```bash
# Показати список без видалення
node file-organizer.js cleanup /path/to/directory --older-than 90

Приклад bash:
node file-organizer.js cleanup "C:\Users\Admin\Downloads" --older-than 90


#  видалення
node file-organizer.js cleanup /path/to/directory --older-than 90 --confirm

Приклад bash:
node file-organizer.js cleanup "C:\Users\Admin\Downloads" --older-than 90 --confirm
```

---

## Структура проєкту

```
file-organizer/
├── package.json          
├── .gitignore
├── README.md
├── file-organizer.js     # точка входу + відображення
└── lib/
    ├── scanner.js        # команда scan
    ├── errors.js         # перевірка помилок
    ├── utils.js          # додаткові функції
    ├── duplicates.js     # команда duplicates
    ├── organizer.js      # команда organize
    └── cleanup.js        # команда cleanup
```

---

## Обробка помилок

Усі файлові операції загорнуті в `try...catch`. Коди помилок обробляються явно:

- `ENOENT` - директорія або файл не знайдено
- `EACCES` - немає прав доступу
- інші - виводиться повне повідомлення

При критичній помилці програма завершується з кодом `1` (`process.exit(1)`).
