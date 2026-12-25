with open('src/locales/fr.json', 'rb') as f:
    content = f.read()
    idx = content.find(b'Gestion de flotte')
    print('fr.json bytes around match:')
    print(repr(content[idx:idx+60]))
    
with open('fix_locales.js', 'rb') as f:
    content = f.read()
    idx = content.find(b'Gestion de flotte')
    print('fix_locales.js bytes around match:')
    print(repr(content[idx:idx+60]))