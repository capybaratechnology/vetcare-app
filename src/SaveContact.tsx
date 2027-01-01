import { Button } from '@mui/material';
import PersonAddAlt from '@mui/icons-material/PersonAddAlt';
import WhatsApp from '@mui/icons-material/WhatsApp';
import { chatLink, contactCard } from './contact';
import { slugify } from './clinic';
// Saves the clinic's number in the visitor's contacts, or opens a chat with it.
export default function SaveContact({
  name,
  phone,
  message,
  demo,
}: {
  name: string;
  phone: string;
  message: string;
  // The demo number is made up: no chat is offered.
  demo: boolean;
}) {
  function save() {
    const url = URL.createObjectURL(
      new Blob([contactCard(name, phone)], { type: 'text/vcard;charset=utf-8' }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = (slugify(name) || 'contacto') + '.vcf';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  return (
    <div className="save-contact">
      <Button variant="contained" startIcon={<PersonAddAlt />} onClick={save}>
        Guardar contacto
      </Button>
      {!demo && (
        <Button
          variant="outlined"
          startIcon={<WhatsApp />}
          href={chatLink(phone, message)}
          target="_blank"
          rel="noopener"
        >
          Escribir por WhatsApp
        </Button>
      )}
    </div>
  );
}
