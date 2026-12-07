# Relato

1. O app explica por que precisa da câmera, da galeria ou da localização antes de pedir a permissão.
2. Se a permissão for negada, ele avisa o que ficou indisponível e oferece um botão para abrir as configurações do aparelho.
3. Sem GPS, ainda é possível salvar a ocorrência; latitude, longitude e precisão ficam sem valor.
4. Sem leitura da bússola, o registro também pode ser salvo com o rumo indicado como indisponível.
5. A bússola do celular mede o norte magnético, então pode haver diferença em relação ao norte geográfico e à direção visual.
6. A direção também pode variar com a posição do aparelho e com interferência magnética próxima.
7. Copiamos cada foto para a pasta privada do app para que ela continue disponível se a imagem original da galeria for movida ou apagada.
8. A lista e os dados das ocorrências ficam salvos localmente em JSON no AsyncStorage.

> Antes da entrega, completem a frase sobre a diferença observada com o que vocês verificarem no celular físico durante a gravação.
