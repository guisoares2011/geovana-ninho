import { Link } from 'react-router-dom';
import { Cabecalho } from '../components/ui/Basicos.tsx';

export default function NaoEncontrada() {
  return (
    <>
      <Cabecalho titulo="Página não encontrada" />
      <p className="apoio">
        O endereço não existe ou mudou. <Link to="/">Voltar ao início</Link>
      </p>
    </>
  );
}
