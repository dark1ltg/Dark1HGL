import { useContext } from 'react'
import GameContext from '../../GameContext'
import { useTranslation } from 'react-i18next'

const Description = () => {
  const { t } = useTranslation('gamepage')
  const { gameExtraInfo, runner } = useContext(GameContext)

  const extraDescription =
    gameExtraInfo?.about?.description ||
    gameExtraInfo?.about?.shortDescription ||
    ''

  let description = extraDescription

  if (!description && runner !== 'sideload') {
    description = t('generic.noDescription', 'No description available')
  }

  return <div className="summary">{description}</div>
}

export default Description
