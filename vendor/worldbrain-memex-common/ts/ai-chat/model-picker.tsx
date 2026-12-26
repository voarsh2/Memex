import React, { useEffect, useState } from 'react'
import styled from 'styled-components'
import TextField from '../common-ui/components/text-field'
import type { AIModelList } from '../summarization/types'

/** The models which can be asked for now, to search and choose from */
export default function ModelPicker(props: {
    listModels: () => Promise<AIModelList>
    selected: string
    onSelect: (model: string) => void
}) {
    const [list, setList] = useState<AIModelList | null>(null)
    const [search, setSearch] = useState('')

    useEffect(() => {
        props
            .listModels()
            .then(setList, (err) => setList({ models: [], error: err.message }))
    }, [])

    if (!list) {
        return <Note>Loading models…</Note>
    }
    if (!list.models.length) {
        return <Note>{list.error ?? 'No models are on offer'}</Note>
    }
    const chosen = props.selected || list.defaultModel
    const words = search.toLowerCase().split(' ')

    return (
        <Container>
            <TextField
                placeholder="Search models"
                value={search}
                onChange={(e) =>
                    setSearch((e.target as HTMLInputElement).value)
                }
                onKeyDown={(e) => e.stopPropagation()}
            />
            <List>
                {list.models
                    .filter((model) =>
                        words.every((word) =>
                            `${model.id} ${model.name}`
                                .toLowerCase()
                                .includes(word),
                        ),
                    )
                    .map((model) => (
                        <Model
                            key={model.id}
                            selected={model.id === chosen}
                            onClick={() => props.onSelect(model.id)}
                        >
                            {model.name}
                            {model.name !== model.id && <Id>{model.id}</Id>}
                        </Model>
                    ))}
            </List>
        </Container>
    )
}

const Container = styled.div`
    display: flex;
    flex-direction: column;
    gap: 5px;
    padding: 10px;
    width: 300px;
`

const List = styled.div`
    max-height: 300px;
    overflow-y: auto;
`

const Model = styled.div<{ selected: boolean }>`
    display: flex;
    flex-direction: column;
    padding: 6px 8px;
    border-radius: 5px;
    cursor: pointer;
    font-size: 13px;
    color: ${(props) => props.theme.colors.white};
    background: ${(props) =>
        props.selected ? props.theme.colors.greyScale2 : 'transparent'};

    &:hover {
        background: ${(props) => props.theme.colors.greyScale3};
    }
`

const Id = styled.span`
    font-size: 11px;
    color: ${(props) => props.theme.colors.greyScale5};
`

const Note = styled.div`
    padding: 10px;
    width: 300px;
    color: ${(props) => props.theme.colors.greyScale5};
    font-size: 13px;
`
